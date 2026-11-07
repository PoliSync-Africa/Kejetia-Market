import { NextResponse } from "next/server";
import { readJsonObjectLimited } from "@/lib/limited-json";
import { ObjectId } from "mongodb";
import { getCurrentUser } from "@/lib/auth";
import { getMongoClient } from "@/lib/mongodb";
import { createOrderNotification } from "@/lib/order-notifications";
import { getFullyEligibleSellerIdsAfterConfirmation, markSellerPayoutsEligibleForSettlement } from "@/lib/seller-payout-accounting";

type SellerTracking = { status?: string };
type ItemAllocation = {
  itemId: string;
  sellerId: string;
  sellerName?: string;
  productName?: string;
  payoutStatus?: string;
  deliveryStatus?: string;
};
type OrderForConfirmation = {
  _id: ObjectId;
  buyerId: ObjectId;
  updatedAt?: Date | string | null;
  status?: string;
  payment?: { status?: string; provider?: string; reference?: string };
  items?: Array<{ productId?: ObjectId | string; sellerId?: string; name?: string }>;
  sellerDeliveryTracking?: Record<string, SellerTracking>;
  dispute?: { status?: string };
  disputeStatus?: string;
  financial?: {
    sellerPayoutStatus?: string;
    sellerPayoutEligibleAt?: Date | string | null;
    itemAllocations?: ItemAllocation[];
    allocations?: { items?: ItemAllocation[] };
  };
};

export const dynamic = "force-dynamic";

const BLOCKING_DISPUTE_STATES = new Set(["open", "pending", "under_review", "escalated", "resolved_buyer"]);
const TERMINAL_PAYOUT_STATES = ["released", "transferred", "cancelled"];

export async function POST(request: Request, context: { params: Promise<{ id: string }> }) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "Authentication required." }, { status: 401 });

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
  const requestedItemIds: string[] = Array.isArray(body?.itemIds)
    ? [...new Set<string>(body.itemIds.filter((value: unknown): value is string =>
        typeof value === "string" && ObjectId.isValid(value)).map((value: string) => value.toLowerCase()))]
    : [];
  if (!requestedItemIds.length || requestedItemIds.length > 50) {
    return NextResponse.json({ error: "Select between 1 and 50 valid item IDs to confirm receipt." }, { status: 400 });
  }

  const client = await getMongoClient();
  const db = client.db(process.env.MONGODB_DB || "kejetia_market");
  const orders = db.collection<OrderForConfirmation>("orders");
  const orderId = new ObjectId(id);
  const order = await orders.findOne({ _id: orderId, buyerId: user._id });
  if (!order) return NextResponse.json({ error: "Order not found." }, { status: 404 });
  if (order.payment?.status !== "paid") {
    return NextResponse.json({ error: "Delivery can only be confirmed for a verified paid order." }, { status: 409 });
  }

  // A verified Paystack reversal must block payout eligibility, including retries
  // where allocations were already marked eligible before the reversal was detected.
  if (order.payment.provider === "paystack" && typeof order.payment.reference === "string" && order.payment.reference) {
    const reversal = await db.collection("payment_reconciliation").findOne({
      reference: order.payment.reference,
      provider: "paystack",
      $or: [
        { reversalAfterOrderPaid: true },
        { reason: "webhook_verified_terminal_status_reversed" },
        { observations: { $elemMatch: { status: "reversed" } } }
      ]
    }, { projection: { _id: 1 } });
    if (reversal) {
      return NextResponse.json({
        error: "This payment has a verified reversal flagged for manual reconciliation. Seller payout eligibility is blocked until a Super Admin resolves the reversal.",
        payoutStatus: "held_pending_manual_review",
        manualReviewRequired: true
      }, { status: 409, headers: { "Cache-Control": "no-store" } });
    }
  }

  const useCurrentAllocations = Boolean(order.financial?.itemAllocations?.length);
  const allocationPath = useCurrentAllocations ? "financial.itemAllocations" : "financial.allocations.items";
  const allocations = useCurrentAllocations
    ? order.financial!.itemAllocations!
    : order.financial?.allocations?.items || [];
  if (!allocations.length) {
    return NextResponse.json({ error: "This order has no item-level payout records. Contact support for a safe reconciliation." }, { status: 409 });
  }
  const normalizedItemId = (value: unknown) => typeof value === "string" ? value.trim().toLowerCase() : "";
  const selected = allocations.filter((allocation) => requestedItemIds.includes(normalizedItemId(allocation.itemId)));
  const allocationCounts = new Map<string, number>();
  for (const allocation of allocations) {
    const itemId = normalizedItemId(allocation.itemId);
    if (itemId && requestedItemIds.includes(itemId)) {
      allocationCounts.set(itemId, (allocationCounts.get(itemId) || 0) + 1);
    }
  }
  const ambiguousItemIds = requestedItemIds.filter((itemId) => allocationCounts.get(itemId) !== 1);
  if (ambiguousItemIds.length || selected.length !== requestedItemIds.length) {
    return NextResponse.json({
      error: "One or more selected item IDs are missing or duplicated in the order's payout records. Contact support for a safe reconciliation.",
      ambiguousItemIds
    }, { status: 409 });
  }
  if (selected.some((allocation) => String(allocation.payoutStatus || "") === "cancelled")) {
    return NextResponse.json({ error: "A cancelled seller allocation cannot be confirmed for payout. Contact support for reconciliation." }, { status: 409 });
  }
  if (selected.every((allocation) => ["eligible_pending_settlement", "released", "transferred"].includes(String(allocation.payoutStatus || "")))) {
    // Repair a missing ledger entry only while atomically touching the same order
    // revision. This makes a concurrent reversal webhook conflict with this repair.
    const aggregateStatus = order.financial?.sellerPayoutStatus || "partially_eligible_pending_settlement";
    const syncTime = new Date();
    let syncResult: "synced" | "reversal" | "stale";
    const syncSession = client.startSession();
    try {
      syncResult = await syncSession.withTransaction<"synced" | "reversal" | "stale">(async () => {
        if (order.payment?.provider === "paystack" && typeof order.payment.reference === "string" && order.payment.reference) {
          const reversal = await db.collection("payment_reconciliation").findOne({
            reference: order.payment.reference,
            provider: "paystack",
            $or: [
              { reversalAfterOrderPaid: true },
              { reason: "webhook_verified_terminal_status_reversed" },
              { observations: { $elemMatch: { status: "reversed" } } }
            ]
          }, { session: syncSession, projection: { _id: 1 } });
          if (reversal) return "reversal";
        }
        const revisionGuard = await orders.updateOne(
          { _id: orderId, buyerId: user._id, updatedAt: order.updatedAt ?? null, "payment.status": "paid" },
          { $set: { updatedAt: syncTime } },
          { session: syncSession }
        );
        if (revisionGuard.matchedCount !== 1) return "stale";
        await db.collection("financial_ledger").updateOne(
          { orderId, type: "sale" },
          {
            $set: {
              sellerPayoutStatus: aggregateStatus,
              updatedAt: syncTime,
              ...(aggregateStatus === "eligible_pending_settlement" && order.financial?.sellerPayoutEligibleAt
                ? { sellerPayoutEligibleAt: order.financial.sellerPayoutEligibleAt }
                : {})
            },
            ...(aggregateStatus !== "eligible_pending_settlement" || !order.financial?.sellerPayoutEligibleAt
              ? { $unset: { sellerPayoutEligibleAt: "" } }
              : {}),
            $setOnInsert: { orderId, type: "sale", createdAt: syncTime }
          },
          { upsert: true, session: syncSession }
        );
        const eligibleSellerIds = getFullyEligibleSellerIdsAfterConfirmation(allocations, []);
        await markSellerPayoutsEligibleForSettlement(
          db,
          orderId,
          eligibleSellerIds,
          syncTime,
          syncSession,
          "buyer_confirmation"
        );
        return "synced";
      });
    } catch (error) {
      console.error("Failed to reconcile delivery-confirmation ledger state:", error);
      return NextResponse.json({
        error: "The items are already confirmed, but the financial ledger could not be synchronized safely. Retry or contact support. No payment transfer was initiated."
      }, { status: 503, headers: { "Cache-Control": "no-store" } });
    } finally {
      await syncSession.endSession();
    }
    if (syncResult === "reversal") {
      return NextResponse.json({
        error: "This payment has a verified reversal flagged for manual reconciliation. Seller payout eligibility is blocked until a Super Admin resolves the reversal.",
        payoutStatus: "held_pending_manual_review",
        manualReviewRequired: true
      }, { status: 409, headers: { "Cache-Control": "no-store" } });
    }
    if (syncResult !== "synced") {
      return NextResponse.json({ error: "The order changed during reconciliation. Refresh and try again." }, { status: 409, headers: { "Cache-Control": "no-store" } });
    }
    return NextResponse.json({
      ok: true,
      confirmedItemIds: requestedItemIds,
      payoutStatus: aggregateStatus,
      message: "These item allocations are already confirmed or settled. Financial ledger status was synchronized safely; no payment transfer was initiated."
    });
  }
  const alreadyEligibleStates = ["eligible_pending_settlement", "released", "transferred"];
  const pendingSelected = selected.filter((allocation) =>
    String(allocation.payoutStatus || "") === "held_pending_delivery_confirmation" &&
    allocation.deliveryStatus !== "buyer_confirmed"
  );
  const invalidStateItems = selected.filter((allocation) =>
    !alreadyEligibleStates.includes(String(allocation.payoutStatus || "")) &&
    !pendingSelected.includes(allocation)
  );
  if (invalidStateItems.length) {
    return NextResponse.json({
      error: "One or more selected allocations have an unexpected payout state. Contact support for reconciliation.",
      itemIds: invalidStateItems.map((allocation) => allocation.itemId)
    }, { status: 409 });
  }
  const pendingItemIds = pendingSelected.map((allocation) => normalizedItemId(allocation.itemId));
  // Keep the exact persisted IDs for MongoDB filters so legacy casing/whitespace
  // variants are matched as stored, while API comparisons remain normalized.
  const pendingStoredItemIds = pendingSelected.map((allocation) => String(allocation.itemId));
  if (!pendingItemIds.length) {
    return NextResponse.json({ error: "No selected item allocations are awaiting receipt confirmation." }, { status: 409 });
  }

  const notDelivered = pendingSelected.filter((allocation) => order.sellerDeliveryTracking?.[allocation.sellerId]?.status !== "delivered");
  if (notDelivered.length) {
    return NextResponse.json({
      error: "Each selected item's seller must record delivery before you confirm receipt.",
      itemIdsNotDelivered: notDelivered.map((allocation) => allocation.itemId)
    }, { status: 409 });
  }

  const disputeState = String(order.dispute?.status || order.disputeStatus || "").toLowerCase();
  if (BLOCKING_DISPUTE_STATES.has(disputeState)) {
    return NextResponse.json({ error: "Payout eligibility is blocked while an order-level dispute is active." }, { status: 409 });
  }

  const now = new Date();
  const selectedSet = new Set(requestedItemIds);
  const allEligibleAfterConfirmation = allocations.every((allocation) =>
    ["eligible_pending_settlement", "released", "transferred"].includes(String(allocation.payoutStatus || "")) ||
    (selectedSet.has(normalizedItemId(allocation.itemId)) && !["cancelled"].includes(String(allocation.payoutStatus || "")))
  );
  const aggregatePayoutStatus = allEligibleAfterConfirmation
    ? "eligible_pending_settlement"
    : "partially_eligible_pending_settlement";

  const confirmationFields: Record<string, unknown> = {
    "deliveryConfirmation.status": "item_level_confirmation",
    "deliveryConfirmation.updatedAt": now,
    "financial.sellerPayoutStatus": aggregatePayoutStatus,
    updatedAt: now
  };
  if (allEligibleAfterConfirmation) {
    confirmationFields["financial.sellerPayoutEligibleAt"] = now;
  }
  for (const itemId of pendingItemIds) {
    confirmationFields[`deliveryConfirmation.items.${itemId}.status`] = "buyer_confirmed";
    confirmationFields[`deliveryConfirmation.items.${itemId}.confirmedAt`] = now;
    confirmationFields[`deliveryConfirmation.items.${itemId}.confirmedBy`] = user._id;
  }

  type DeliveryConfirmationEntry = {
    itemIds: string[];
    confirmedAt: Date;
    confirmedBy: ObjectId;
    payoutStatus: string;
  };
  type DeliveryConfirmationLedger = {
    orderId: ObjectId;
    type: string;
    sellerPayoutStatus?: string;
    sellerPayoutEligibleAt?: Date;
    updatedAt?: Date;
    createdAt?: Date;
    deliveryConfirmations?: DeliveryConfirmationEntry[];
  };

  let updateResult: { matchedCount: number } = { matchedCount: 0 };
  const session = client.startSession();
  try {
    await session.withTransaction(async () => {
    updateResult = await orders.updateOne(
    {
      _id: orderId,
      buyerId: user._id,
      updatedAt: order.updatedAt ?? null,
      "payment.status": "paid",
      "financial.sellerPayoutStatus": { $nin: TERMINAL_PAYOUT_STATES },
      $and: [
        { $or: [
          { "dispute.status": { $exists: false } },
          { "dispute.status": { $nin: ["open", "pending", "under_review", "escalated"] } }
        ] },
        { $or: [
          { disputeStatus: { $exists: false } },
          { disputeStatus: { $nin: ["open", "pending", "under_review", "escalated"] } }
        ] },
        ...pendingStoredItemIds.map((itemId) => ({ [allocationPath]: { $elemMatch: { itemId, payoutStatus: "held_pending_delivery_confirmation", deliveryStatus: { $ne: "buyer_confirmed" } } } }))
      ]
    },
    {
      $set: {
        ...confirmationFields,
        [`${allocationPath}.$[allocation].deliveryStatus`]: "buyer_confirmed",
        [`${allocationPath}.$[allocation].payoutStatus`]: "eligible_pending_settlement",
        [`${allocationPath}.$[allocation].payoutEligibleAt`]: now
      },
      ...(!allEligibleAfterConfirmation
        ? { $unset: { "financial.sellerPayoutEligibleAt": "" } }
        : {})
    },
    {
      session,
      arrayFilters: [{
        "allocation.itemId": { $in: pendingStoredItemIds },
        "allocation.payoutStatus": "held_pending_delivery_confirmation"
      }]
    }
  );
      if (updateResult.matchedCount !== 1) return;
    await db.collection<DeliveryConfirmationLedger>("financial_ledger").updateOne(
    { orderId, type: "sale" },
    {
      $set: {
        sellerPayoutStatus: aggregatePayoutStatus,
        ...(allEligibleAfterConfirmation ? { sellerPayoutEligibleAt: now } : {}),
        updatedAt: now
      },
      ...(!allEligibleAfterConfirmation ? { $unset: { sellerPayoutEligibleAt: "" } } : {}),
      $setOnInsert: { orderId, type: "sale", createdAt: now },
      $push: {
        deliveryConfirmations: {
          itemIds: pendingItemIds,
          confirmedAt: now,
          confirmedBy: user._id,
          payoutStatus: aggregatePayoutStatus
        }
      }
    },
    { upsert: true, session }
    );
    const eligibleSellerIds = getFullyEligibleSellerIdsAfterConfirmation(allocations, pendingStoredItemIds);
    await markSellerPayoutsEligibleForSettlement(
      db,
      orderId,
      eligibleSellerIds,
      now,
      session,
      "buyer_confirmation"
    );
    });
  } catch (error) {
    console.error("Delivery confirmation transaction failed:", error);
    return NextResponse.json({
      error: "Receipt confirmation could not be committed safely. No payment transfer was initiated; please retry."
    }, { status: 503, headers: { "Cache-Control": "no-store" } });
  } finally {
    await session.endSession();
  }

  if (updateResult.matchedCount !== 1) {
    const latest = await orders.findOne({ _id: orderId, buyerId: user._id });
    const latestAllocations = latest?.financial?.itemAllocations?.length
      ? latest.financial.itemAllocations
      : latest?.financial?.allocations?.items || [];
    if (latest && requestedItemIds.every((itemId) =>
      latestAllocations.some((allocation) =>
        String(allocation.itemId).trim().toLowerCase() === itemId &&
        ["eligible_pending_settlement", "released", "transferred"].includes(String(allocation.payoutStatus || ""))
      )
    )) {
      return NextResponse.json({
        ok: true,
        confirmedItemIds: requestedItemIds,
        payoutStatus: latest.financial?.sellerPayoutStatus || aggregatePayoutStatus,
        message: "These items were already confirmed. No payment transfer was initiated."
      });
    }
    return NextResponse.json({ error: "The order changed or the selected allocations are not eligible for confirmation. Refresh and try again." }, { status: 409 });
  }

  const notifiedSellers = new Map<string, { sellerId: string; sellerName: string; itemIds: string[] }>();
  for (const allocation of pendingSelected) {
    const sellerId = String(allocation.sellerId || "");
    if (!sellerId || !ObjectId.isValid(sellerId)) continue;
    const existing = notifiedSellers.get(sellerId) || {
      sellerId,
      sellerName: String(allocation.sellerName || "Seller"),
      itemIds: []
    };
    existing.itemIds.push(String(allocation.itemId));
    notifiedSellers.set(sellerId, existing);
  }
  for (const seller of notifiedSellers.values()) {
    await createOrderNotification(db, {
      recipientId: new ObjectId(seller.sellerId),
      orderId: id,
      event: `buyer_confirmed_items_${seller.sellerId}_${pendingItemIds.slice().sort().join("_")}`,
      title: "Buyer confirmed receipt",
      message: `The buyer confirmed receipt of ${seller.itemIds.length} item allocation(s) in order ${id}. Your allocation is eligible for controlled settlement review; no transfer has been made.`,
      metadata: { sellerId: seller.sellerId, itemIds: seller.itemIds, payoutStatus: "eligible_pending_settlement" }
    });
  }

  return NextResponse.json({
    ok: true,
    confirmedItemIds: requestedItemIds,
    confirmedAt: now.toISOString(),
    payoutStatus: aggregatePayoutStatus,
    message: "Selected item receipt confirmed. Only the selected item allocations are eligible for controlled settlement; no transfer has been made."
  }, { headers: { "Cache-Control": "no-store" } });
}
