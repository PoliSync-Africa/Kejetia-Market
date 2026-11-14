import { NextResponse } from "next/server";
import { ObjectId } from "mongodb";
import { getCurrentSuperAdmin } from "@/lib/super-admin-auth";
import { getDatabase, getMongoClient } from "@/lib/mongodb";
import { readJsonObjectLimited } from "@/lib/limited-json";

export const dynamic = "force-dynamic";
const ACTIVE_STATES = ["open", "pending", "under_review", "escalated"];
const REVIEW_DECISIONS = ["under_review", "resolved_seller", "resolved_buyer"];

export async function GET() {
  const admin = await getCurrentSuperAdmin({ requireRecentMfa: true });
  if (!admin) return NextResponse.json({ error: "Authentication required." }, { status: 401, headers: { "Cache-Control": "no-store" } });
  const db = await getDatabase();
  const items = await db.collection("order_disputes")
    .find({ status: { $in: [...ACTIVE_STATES, "resolved_buyer"] } })
    .sort({ createdAt: -1 })
    .limit(100)
    .toArray();

  const orderIds = [...new Map(items
    .filter((item) => item.orderId instanceof ObjectId)
    .map((item) => [item.orderId.toString(), item.orderId])).values()];
  const orders = orderIds.length
    ? await db.collection("orders").find(
      { _id: { $in: orderIds } },
      { projection: { total: 1, currency: 1, payment: 1, "financial.refundStatus": 1, "financial.refundedAmountGhs": 1 } }
    ).toArray()
    : [];
  const orderById = new Map(orders.map((order) => [order._id.toString(), order]));

  const caseIds = items.map((item) => item._id).filter((id) => id instanceof ObjectId);
  const refundRecords = caseIds.length
    ? await db.collection("payment_refunds").find(
      { caseId: { $in: caseIds } },
      { projection: { caseId: 1, providerReference: 1, amountMinor: 1, amountGhs: 1, status: 1, updatedAt: 1 } }
    ).toArray()
    : [];
  const refundByCaseId = new Map(refundRecords.map((record) => [record.caseId.toString(), record]));

  const enrichedItems = items.map((item) => {
    const order = item.orderId instanceof ObjectId ? orderById.get(item.orderId.toString()) : null;
    const refund = item._id instanceof ObjectId ? refundByCaseId.get(item._id.toString()) : null;
    const orderTotal = Number(order?.total);
    return {
      ...item,
      orderTotal: Number.isFinite(orderTotal) && orderTotal > 0 ? orderTotal : null,
      currency: String(order?.currency || "GHS"),
      paymentProvider: String(order?.payment?.provider || ""),
      refundStatus: refund?.status || item.refundStatus || order?.financial?.refundStatus || null,
      refundAmountGhs: Number(refund?.amountGhs ?? item.refundAmountGhs ?? 0),
      refundReference: refund?.providerReference || item.refundReference || null,
      refundedAmountGhs: Number(order?.financial?.refundedAmountGhs || 0),
    };
  });
  return NextResponse.json({ items: enrichedItems }, { headers: { "Cache-Control": "no-store" } });
}

export async function PATCH(request: Request) {
  const admin = await getCurrentSuperAdmin({ requireRecentMfa: true });
  if (!admin) return NextResponse.json({ error: "Authentication required." }, { status: 401, headers: { "Cache-Control": "no-store" } });
  const parsed = await readJsonObjectLimited(request, 16 * 1024);
  if (parsed.kind === "too_large") return NextResponse.json({ error: "Request body is too large." }, { status: 413 });
  if (parsed.kind !== "ok" || !parsed.value || typeof parsed.value !== "object" || Array.isArray(parsed.value)) {
    return NextResponse.json({ error: "Provide a valid dispute decision." }, { status: 400 });
  }
  const body = parsed.value as Record<string, unknown>;
  const caseId = typeof body.caseId === "string" ? body.caseId : "";
  const decision = typeof body.decision === "string" ? body.decision : "";
  const reason = typeof body.reason === "string" ? body.reason.trim() : "";
  if (!ObjectId.isValid(caseId) || !REVIEW_DECISIONS.includes(decision)) {
    return NextResponse.json({ error: "Select a valid dispute case and decision." }, { status: 400 });
  }
  if (reason.length < 10 || reason.length > 1000) {
    return NextResponse.json({ error: "Provide a decision reason between 10 and 1,000 characters." }, { status: 400 });
  }

  const client = await getMongoClient();
  const db = await getDatabase();
  const session = client.startSession();
  const id = new ObjectId(caseId);
  const now = new Date();
  const outcome: { value: "saved" | "not_found" | "conflict" } = { value: "conflict" };
  const disputes = db.collection<{ _id: ObjectId; orderId: ObjectId; status: string; history?: Array<{ status: string; actorId: string; note: string; createdAt: Date }> }>("order_disputes");
  try {
    await session.withTransaction(async () => {
      outcome.value = "conflict";
      const dispute = await disputes.findOne({ _id: id }, { session });
      if (!dispute) { outcome.value = "not_found"; return; }
      if (!ACTIVE_STATES.includes(String(dispute.status))) { outcome.value = "conflict"; return; }
      const order = await db.collection("orders").findOne({ _id: dispute.orderId }, { session });
      if (!order) { outcome.value = "not_found"; return; }
      const update = await db.collection("orders").updateOne(
        {
          _id: dispute.orderId,
          updatedAt: order.updatedAt ?? null,
          $and: [
            { $or: [{ "dispute.status": { $exists: false } }, { "dispute.status": { $in: ACTIVE_STATES } }] },
            { $or: [{ disputeStatus: { $exists: false } }, { disputeStatus: { $in: ACTIVE_STATES } }] }
          ]
        },
        {
          $set: {
            "dispute.status": decision,
            "dispute.updatedAt": now,
            "dispute.reviewedBy": admin._id,
            "dispute.resolutionNote": reason,
            disputeStatus: decision,
            updatedAt: now,
            ...(decision === "resolved_buyer" ? {
              "financial.sellerPayoutStatus": "held_pending_manual_review",
              "financial.payoutHoldReason": "dispute_resolved_for_buyer_pending_refund"
            } : {})
          }
        },
        { session }
      );
      if (update.modifiedCount !== 1) { outcome.value = "conflict"; return; }
      await disputes.updateOne(
        { _id: id, status: { $in: ACTIVE_STATES } },
        {
          $set: { status: decision, reviewedBy: admin._id, reviewedAt: now, resolutionNote: reason, updatedAt: now },
          $push: { history: { status: decision, actorId: admin._id, note: reason, createdAt: now } }
        },
        { session }
      );
      if (decision === "resolved_buyer") {
        await db.collection("financial_ledger").updateOne(
          { orderId: dispute.orderId, type: "sale" },
          { $set: { sellerPayoutStatus: "held_pending_manual_review", payoutHoldReason: "dispute_resolved_for_buyer_pending_refund", updatedAt: now } },
          { session }
        );
      }
      await db.collection("admin_audit_log").insertOne({
        actorId: admin._id,
        actorType: "super_admin",
        action: "order_dispute_decided",
        targetType: "order_dispute",
        targetId: id,
        orderId: dispute.orderId,
        decision,
        reason,
        createdAt: now,
        financialTransferInitiated: false
      }, { session });
      outcome.value = "saved";
    });
  } catch (error) {
    console.error("Super Admin dispute decision failed:", error);
    return NextResponse.json({ error: "The dispute decision could not be saved safely." }, { status: 503, headers: { "Cache-Control": "no-store" } });
  } finally {
    await session.endSession();
  }
  if (outcome.value === "not_found") return NextResponse.json({ error: "Dispute or order not found." }, { status: 404 });
  if (outcome.value !== "saved") return NextResponse.json({ error: "The dispute changed or already has a decision. Refresh the queue." }, { status: 409 });
  return NextResponse.json({
    ok: true,
    status: decision,
    financialTransferInitiated: false,
    message: decision === "resolved_buyer"
      ? "Dispute resolved for the buyer. Seller funds remain held pending a separately authorized refund or financial reconciliation; no transfer was initiated."
      : decision === "resolved_seller"
        ? "Dispute resolved for the seller. Any settlement still requires normal eligibility and controlled payout checks; no transfer was initiated."
        : "Dispute marked under review. Payout eligibility remains blocked."
  }, { headers: { "Cache-Control": "no-store" } });
}
