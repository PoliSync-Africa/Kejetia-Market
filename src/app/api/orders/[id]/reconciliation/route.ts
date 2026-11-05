import { NextResponse } from "next/server";
import { readJsonObjectLimited } from "@/lib/limited-json";
import { ObjectId } from "mongodb";
import { getCurrentUser } from "@/lib/auth";
import { getMongoClient } from "@/lib/mongodb";
import { createOrderNotification } from "@/lib/order-notifications";

type Allocation = { itemId: string; productName?: string; sellerId: string | ObjectId; sellerName?: string; payoutStatus?: string; deliveryStatus?: string };
type Tracking = { status?: string; updatedAt?: Date | string };
type RequestRecord = { requestId: string; itemId: string; sellerId: string; sellerName: string; productName: string; reason: string; evidence: string[]; status: string; requestedAt: Date; deliveredAt: Date; eligibleAfter: Date };
type Order = { _id: ObjectId; status?: string; payment?: { status?: string }; sellerDeliveryTracking?: Record<string, Tracking>; dispute?: { status?: string }; disputeStatus?: string; financial?: { itemAllocations?: Allocation[]; allocations?: { items?: Allocation[] } }; reconciliationRequests?: RequestRecord[] };

export const dynamic = "force-dynamic";
const WAIT_MS = 48 * 60 * 60 * 1000;
const ACTIVE_REQUESTS = ["pending_manual_review", "under_review", "approved_pending_action"];
const ACTIVE_DISPUTES = ["open", "pending", "under_review", "escalated"];

function dateValue(value: unknown): Date | null {
  const date = value instanceof Date ? value : typeof value === "string" ? new Date(value) : null;
  return date && Number.isFinite(date.getTime()) ? date : null;
}

export async function POST(request: Request, context: { params: Promise<{ id: string }> }) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "Authentication required." }, { status: 401 });
  if (user.role !== "seller" || user.sellerStatus !== "approved") return NextResponse.json({ error: "Approved seller access required." }, { status: 403 });
  const { id } = await context.params;
  if (!ObjectId.isValid(id)) return NextResponse.json({ error: "Order not found." }, { status: 404 });

  const parsedBody = await readJsonObjectLimited(request, 16 * 1024);
  if (parsedBody.kind === "too_large") {
    return NextResponse.json({ error: "Request body is too large." }, { status: 413, headers: { "Cache-Control": "no-store" } });
  }
  if (parsedBody.kind !== "ok") {
    return NextResponse.json({ error: "Invalid request body." }, { status: 400, headers: { "Cache-Control": "no-store" } });
  }
  const body = parsedBody.value;
  const rawItemIds: unknown[] = Array.isArray(body?.itemIds) ? body.itemIds : [];
  if (!rawItemIds.length || rawItemIds.length > 50 || rawItemIds.some((v) => typeof v !== "string" || !v.trim() || v.trim().length > 100)) {
    return NextResponse.json({ error: "Select between 1 and 50 valid item allocations." }, { status: 400 });
  }
  const itemIds = rawItemIds.map((v) => (v as string).trim().toLowerCase());
  if (new Set(itemIds).size !== itemIds.length) {
    return NextResponse.json({ error: "Duplicate item IDs are not allowed. Select each item allocation once." }, { status: 400 });
  }
  const reason = typeof body?.reason === "string" ? body.reason.trim().slice(0, 1000) : "";
  if (reason.length < 10) return NextResponse.json({ error: "Explain why reconciliation is needed in at least 10 characters." }, { status: 400 });
  const evidence: string[] = Array.isArray(body?.evidence)
    ? [...new Set<string>(body.evidence.filter((v: unknown): v is string => typeof v === "string" && v.trim().length > 0 && v.trim().length <= 500).map((v: string) => v.trim()))].slice(0, 10)
    : [];

  const db = (await getMongoClient()).db(process.env.MONGODB_DB || "kejetia_market");
  const orders = db.collection<Order>("orders");
  const orderId = new ObjectId(id);
  const order = await orders.findOne({ _id: orderId });
  if (!order) return NextResponse.json({ error: "Order not found." }, { status: 404 });
  if (order.payment?.status !== "paid") return NextResponse.json({ error: "Only verified paid orders can be reconciled." }, { status: 409 });
  if (["cancelled", "refunded"].includes(String(order.status))) return NextResponse.json({ error: "Cancelled or refunded orders cannot be reconciled." }, { status: 409 });
  const dispute = String(order.dispute?.status || order.disputeStatus || "").toLowerCase();
  if (ACTIVE_DISPUTES.includes(dispute)) return NextResponse.json({ error: "An active order dispute blocks a parallel reconciliation request." }, { status: 409 });

  // Prefer the current schema only when it actually contains records; otherwise fall back
  // to legacy records. Use the same chosen schema for the atomic write guard below.
  const useCurrentAllocations = Boolean(order.financial?.itemAllocations?.length);
  const allocationPath = useCurrentAllocations ? "financial.itemAllocations" : "financial.allocations.items";
  const allocations = useCurrentAllocations ? order.financial!.itemAllocations! : order.financial?.allocations?.items || [];
  if (!allocations.length) return NextResponse.json({ error: "No item-level payout records exist. Contact support for manual review." }, { status: 409 });
  const normalizedItemId = (value: unknown) => typeof value === "string" ? value.trim().toLowerCase() : "";
  const selected = allocations.filter((a) => itemIds.includes(normalizedItemId(a.itemId)));
  const allocationCounts = new Map<string, number>();
  for (const allocation of allocations) {
    const allocationItemId = normalizedItemId(allocation.itemId);
    if (allocationItemId && itemIds.includes(allocationItemId)) {
      allocationCounts.set(allocationItemId, (allocationCounts.get(allocationItemId) || 0) + 1);
    }
  }
  const ambiguousItemIds = itemIds.filter((itemId) => allocationCounts.get(itemId) !== 1);
  if (ambiguousItemIds.length) {
    return NextResponse.json({
      error: "One or more selected item IDs are missing or duplicated in the order's payout records. Contact support for manual review.",
      ambiguousItemIds
    }, { status: 409 });
  }
  if (selected.length !== itemIds.length) return NextResponse.json({ error: "A selected item does not belong to this order." }, { status: 400 });
  const sellerId = user._id.toString();
  if (selected.some((a) => String(a.sellerId).trim().toLowerCase() !== sellerId.toLowerCase())) return NextResponse.json({ error: "You may request reconciliation only for your own seller allocations." }, { status: 403 });
  // Keep the persisted allocation ID for exact MongoDB matching; normalize only
  // for API comparisons and the request record exposed to clients.
  const storedItemIdByNormalizedId = new Map(
    selected.map((allocation) => [normalizedItemId(allocation.itemId), String(allocation.itemId)])
  );

  const now = new Date();
  const created: RequestRecord[] = [];
  const alreadyRequested: string[] = [];
  const notEligible: Array<{ itemId: string; reason: string; availableAt?: string }> = [];
  for (const allocation of selected) {
    const itemId = String(allocation.itemId).toLowerCase();
    if ((order.reconciliationRequests || []).some((r) => typeof r.itemId === "string" && r.itemId.trim().toLowerCase() === itemId && ACTIVE_REQUESTS.includes(r.status))) {
      alreadyRequested.push(itemId);
      continue;
    }
    if (["cancelled", "released", "transferred", "eligible_pending_settlement"].includes(String(allocation.payoutStatus || "")) || allocation.deliveryStatus === "buyer_confirmed") {
      notEligible.push({ itemId, reason: "Allocation is cancelled, already confirmed, or eligible for settlement." });
      continue;
    }
    const tracking = order.sellerDeliveryTracking?.[sellerId];
    if (tracking?.status !== "delivered") {
      notEligible.push({ itemId, reason: "Seller delivery tracking must be marked delivered first." });
      continue;
    }
    const deliveredAt = dateValue(tracking.updatedAt);
    if (!deliveredAt) {
      notEligible.push({ itemId, reason: "A valid delivery timestamp is missing; contact support for manual review." });
      continue;
    }
    const eligibleAfter = new Date(deliveredAt.getTime() + WAIT_MS);
    if (now.getTime() < eligibleAfter.getTime()) {
      notEligible.push({ itemId, reason: "The 48-hour buyer confirmation window has not elapsed.", availableAt: eligibleAfter.toISOString() });
      continue;
    }
    created.push({
      requestId: new ObjectId().toString(), itemId, sellerId,
      sellerName: String(allocation.sellerName || [user.firstName, user.surname].filter(Boolean).join(" ") || "Seller").slice(0, 160),
      productName: String(allocation.productName || "Product").slice(0, 200), reason, evidence,
      status: "pending_manual_review", requestedAt: now, deliveredAt, eligibleAfter
    });
  }

  const accepted: RequestRecord[] = [];
  for (const candidate of created) {
    const storedItemId = storedItemIdByNormalizedId.get(normalizedItemId(candidate.itemId));
    if (!storedItemId) {
      notEligible.push({ itemId: candidate.itemId, reason: "The stored allocation ID could not be resolved safely; contact support for manual review." });
      continue;
    }
    const result = await orders.updateOne({
      _id: orderId,
      "payment.status": "paid",
      status: { $nin: ["cancelled", "refunded"] },
      [`sellerDeliveryTracking.${sellerId}.status`]: "delivered",
      [`sellerDeliveryTracking.${sellerId}.updatedAt`]: { $in: [candidate.deliveredAt, order.sellerDeliveryTracking?.[sellerId]?.updatedAt] },
      $and: [
        { $or: [{ "dispute.status": { $exists: false } }, { "dispute.status": { $nin: ACTIVE_DISPUTES } }] },
        { $or: [{ disputeStatus: { $exists: false } }, { disputeStatus: { $nin: ACTIVE_DISPUTES } }] },
        { reconciliationRequests: { $not: { $elemMatch: { itemId: { $in: [candidate.itemId, candidate.itemId.toUpperCase(), candidate.itemId.trim(), candidate.itemId.trim().toUpperCase()] }, status: { $in: ACTIVE_REQUESTS } } } } },
        {
          [allocationPath]: {
            $elemMatch: {
              itemId: storedItemId,
              sellerId: { $in: ObjectId.isValid(sellerId) ? [sellerId, new ObjectId(sellerId)] : [sellerId] },
              payoutStatus: { $nin: ["cancelled", "released", "transferred", "eligible_pending_settlement"] },
              deliveryStatus: { $ne: "buyer_confirmed" }
            }
          }
        }
      ]
    }, { $push: { reconciliationRequests: candidate }, $set: { updatedAt: now } });
    if (result.modifiedCount === 1) accepted.push(candidate);
    else alreadyRequested.push(candidate.itemId);
  }

  if (accepted.length > 0) {
    await createOrderNotification(db, {
      recipientId: user._id,
      orderId: id,
      event: `reconciliation_submitted_${accepted.map((r) => r.requestId).sort().join("_")}`,
      title: "Reconciliation request submitted",
      message: `Your request for ${accepted.length} item allocation(s) in order ${id} was submitted for manual review. The payout remains held while the request is reviewed.`,
      metadata: { requestIds: accepted.map((r) => r.requestId), itemIds: accepted.map((r) => r.itemId), status: "pending_manual_review" }
    });

    // Alert Super Admin accounts for manual review. This notification does not approve
    // the request or initiate a transfer.
    const superAdmins = await db.collection<{ _id: ObjectId }>("users")
      .find({ role: "super_admin", $or: [{ disabledAt: { $exists: false } }, { disabledAt: null }] }, { projection: { _id: 1 } })
      .limit(100)
      .toArray();
    for (const admin of superAdmins) {
      await createOrderNotification(db, {
        recipientId: admin._id,
        orderId: id,
        event: `reconciliation_review_${accepted.map((r) => r.requestId).sort().join("_")}`,
        title: "Seller reconciliation requires review",
        message: `Seller ${String(user.firstName || "Seller")} submitted ${accepted.length} reconciliation item(s) for order ${id}. Review the evidence and decide manually; no payout has been authorized.`,
        metadata: { requestIds: accepted.map((r) => r.requestId), sellerId: sellerId, itemIds: accepted.map((r) => r.itemId), status: "pending_manual_review" }
      });
    }
  }

  return NextResponse.json({
    ok: accepted.length > 0 || (alreadyRequested.length > 0 && notEligible.length === 0),
    createdRequestIds: accepted.map((r) => r.requestId),
    requestedItemIds: accepted.map((r) => r.itemId),
    alreadyRequestedItemIds: [...new Set(alreadyRequested)],
    notEligible,
    payoutStatus: "held_pending_manual_review",
    message: accepted.length > 0 && (notEligible.length > 0 || alreadyRequested.length > 0) ? `Submitted ${accepted.length} item allocation(s) for manual review; ${notEligible.length} item(s) were not eligible and ${alreadyRequested.length} item(s) already have an active request. Payout remains held; no transfer was authorized or initiated.` : accepted.length > 0 ? "Request submitted for manual review. Payout remains held; no transfer was authorized or initiated." : notEligible.length > 0 ? "No new request was created for the ineligible item(s). Payout remains held." : "No new request was created because the selected item(s) already have an active request. Payout remains held."
  }, { status: accepted.length ? 201 : notEligible.length ? 409 : 200, headers: { "Cache-Control": "no-store" } });
}
