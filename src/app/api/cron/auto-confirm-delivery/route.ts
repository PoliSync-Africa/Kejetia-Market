import { timingSafeEqual } from "node:crypto";
import { NextResponse } from "next/server";
import { ObjectId } from "mongodb";
import { getMongoClient } from "@/lib/mongodb";
import { getFullyEligibleSellerIdsAfterConfirmation, markSellerPayoutsEligibleForSettlement } from "@/lib/seller-payout-accounting";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";
export const maxDuration = 120;

const FALLBACK_HOURS = 24;
const BLOCKING_DISPUTE_STATES = ["open", "pending", "under_review", "escalated", "resolved_buyer"];
const TERMINAL_ORDER_STATES = ["cancelled", "refunded"];
const TERMINAL_PAYOUT_STATES = ["released", "transferred", "cancelled"];
const REQUIRED_DELIVERY_FIELDS = ["senderName", "senderPhone", "vehicle", "deliveryTime", "from", "to"] as const;

type TrackingRecord = {
  status?: unknown;
  updatedAt?: Date | string;
  senderName?: unknown;
  senderPhone?: unknown;
  vehicle?: unknown;
  deliveryTime?: unknown;
  from?: unknown;
  to?: unknown;
};
type AllocationRecord = {
  itemId?: unknown;
  sellerId?: unknown;
  payoutStatus?: unknown;
  deliveryStatus?: unknown;
};
type OrderRecord = {
  _id: ObjectId;
  status?: unknown;
  updatedAt?: Date | string;
  payment?: { status?: unknown; provider?: unknown; reference?: unknown };
  dispute?: { status?: unknown };
  disputeStatus?: unknown;
  sellerDeliveryTracking?: Record<string, TrackingRecord>;
  financial?: {
    sellerPayoutStatus?: unknown;
    sellerPayoutEligibleAt?: Date | string;
    itemAllocations?: AllocationRecord[];
    allocations?: { items?: AllocationRecord[] };
  };
};

function authorized(request: Request) {
  const secret = process.env.CRON_SECRET?.trim();
  const supplied = request.headers.get("authorization") || "";
  if (!secret || !supplied.startsWith("Bearer ")) return false;
  const expected = Buffer.from(secret);
  const actual = Buffer.from(supplied.slice(7).trim());
  return expected.length === actual.length && timingSafeEqual(expected, actual);
}

function hasValidDeliveryRecord(tracking: TrackingRecord | undefined, cutoff: Date) {
  if (!tracking || tracking.status !== "delivered") return false;
  const deliveredAt = tracking.updatedAt
    ? tracking.updatedAt instanceof Date ? tracking.updatedAt : new Date(tracking.updatedAt)
    : null;
  if (!deliveredAt || Number.isNaN(deliveredAt.getTime()) || deliveredAt > cutoff) return false;
  return REQUIRED_DELIVERY_FIELDS.every((field) =>
    typeof tracking[field] === "string" && tracking[field].trim().length > 0
  );
}

function hasActiveDispute(order: OrderRecord) {
  const status = String(order.dispute?.status || order.disputeStatus || "").toLowerCase();
  return BLOCKING_DISPUTE_STATES.includes(status) ||
    BLOCKING_DISPUTE_STATES.includes(String(order.dispute?.status || "").toLowerCase()) ||
    BLOCKING_DISPUTE_STATES.includes(String(order.disputeStatus || "").toLowerCase());
}

function getAllocations(order: OrderRecord): { path: "financial.itemAllocations" | "financial.allocations.items"; items: AllocationRecord[] } {
  if (Array.isArray(order.financial?.itemAllocations) && order.financial.itemAllocations.length) {
    return { path: "financial.itemAllocations", items: order.financial.itemAllocations };
  }
  if (Array.isArray(order.financial?.allocations?.items)) {
    return { path: "financial.allocations.items", items: order.financial.allocations.items };
  }
  return { path: "financial.itemAllocations", items: [] };
}

export async function POST(request: Request) {
  if (!process.env.CRON_SECRET) {
    return NextResponse.json({ error: "Delivery fallback is not configured." }, { status: 503 });
  }
  if (!authorized(request)) return NextResponse.json({ error: "Unauthorized." }, { status: 401 });

  const now = new Date();
  const cutoff = new Date(now.getTime() - FALLBACK_HOURS * 60 * 60 * 1000);
  const client = await getMongoClient();
  const db = client.db(process.env.MONGODB_DB || "kejetia_market");
  const orders = db.collection<OrderRecord>("orders");
  // Select only orders that already have at least one allocation whose seller
  // delivery record has passed the 24-hour threshold. Filtering before the
  // limit prevents old, not-yet-eligible orders from starving eligible orders.
  const candidates = await orders.aggregate<{ _id: ObjectId }>([
    {
      $match: {
        "payment.status": "paid",
        status: { $nin: TERMINAL_ORDER_STATES },
        $and: [
          { $or: [{ "dispute.status": { $exists: false } }, { "dispute.status": { $nin: BLOCKING_DISPUTE_STATES } }] },
          { $or: [{ disputeStatus: { $exists: false } }, { disputeStatus: { $nin: BLOCKING_DISPUTE_STATES } }] }
        ],
        $or: [
          { "financial.itemAllocations.payoutStatus": "held_pending_delivery_confirmation" },
          { "financial.allocations.items.payoutStatus": "held_pending_delivery_confirmation" }
        ]
      }
    },
    {
      $project: {
        _id: 1,
        updatedAt: 1,
        payment: 1,
        allocations: {
          $cond: [
            { $gt: [{ $size: { $ifNull: ["$financial.itemAllocations", []] } }, 0] },
            "$financial.itemAllocations",
            { $ifNull: ["$financial.allocations.items", []] }
          ]
        },
        trackingEntries: { $objectToArray: { $ifNull: ["$sellerDeliveryTracking", {}] } }
      }
    },
    { $unwind: "$allocations" },
    {
      $match: {
        "allocations.payoutStatus": "held_pending_delivery_confirmation",
        "allocations.deliveryStatus": { $ne: "buyer_confirmed" },
        "allocations.itemId": { $type: "string" },
        "allocations.sellerId": { $type: "string" }
      }
    },
    {
      $match: {
        $expr: {
          $gt: [
            {
              $size: {
                $filter: {
                  input: "$trackingEntries",
                  as: "entry",
                  cond: {
                    $and: [
                      { $eq: ["$$entry.k", "$allocations.sellerId"] },
                      { $eq: ["$$entry.v.status", "delivered"] },
                      {
                        $eq: [
                          {
                            $type: {
                              $convert: {
                                input: "$$entry.v.updatedAt",
                                to: "date",
                                onError: null,
                                onNull: null
                              }
                            }
                          },
                          "date"
                        ]
                      },
                      {
                        $lte: [
                          {
                            $convert: {
                              input: "$$entry.v.updatedAt",
                              to: "date",
                              onError: null,
                              onNull: null
                            }
                          },
                          cutoff
                        ]
                      },
                      ...REQUIRED_DELIVERY_FIELDS.map((field) => ({
                        $ne: [
                          { $trim: { input: { $convert: { input: { $ifNull: [`$$entry.v.${field}`, ""] }, to: "string", onError: "", onNull: "" } } } },
                          ""
                        ]
                      }))
                    ]
                  }
                }
              }
            },
            0
          ]
        }
      }
    },
    { $group: { _id: "$_id", updatedAt: { $first: "$updatedAt" }, payment: { $first: "$payment" } } },
    // Exclude known Paystack reversals before the batch limit. Otherwise a
    // persistent run of 100 reversed orders can occupy every batch forever.
    {
      $lookup: {
        from: "payment_reconciliation",
        let: { provider: "$payment.provider", reference: "$payment.reference" },
        pipeline: [
          {
            $match: {
              $expr: {
                $and: [
                  { $eq: ["$$provider", "paystack"] },
                  { $ne: ["$$reference", null] },
                  { $ne: ["$$reference", ""] },
                  { $eq: ["$provider", "$$provider"] },
                  { $eq: ["$reference", "$$reference"] },
                  {
                    $or: [
                      { $eq: ["$reversalAfterOrderPaid", true] },
                      { $eq: ["$reason", "webhook_verified_terminal_status_reversed"] },
                      {
                        $in: [
                          "reversed",
                          {
                            $map: {
                              input: { $ifNull: ["$observations", []] },
                              as: "observation",
                              in: "$$observation.status"
                            }
                          }
                        ]
                      }
                    ]
                  }
                ]
              }
            }
          },
          { $limit: 1 },
          { $project: { _id: 1 } }
        ],
        as: "blockingReversals"
      }
    },
    { $match: { blockingReversals: { $size: 0 } } },
    { $sort: { updatedAt: 1, _id: 1 } },
    { $limit: 100 },
    { $project: { _id: 1 } }
  ]).toArray();

  let eligibleAllocations = 0;
  let skippedOrders = 0;
  let processedOrders = 0;

  for (const candidate of candidates) {
    const session = client.startSession();
    try {
      let changedCount = 0;
      await session.withTransaction(async () => {
        const order = await orders.findOne({ _id: candidate._id }, { session });
        if (!order || order.payment?.status !== "paid" || TERMINAL_ORDER_STATES.includes(String(order.status))) {
          skippedOrders += 1;
          return;
        }
        if (hasActiveDispute(order)) {
          skippedOrders += 1;
          return;
        }

        const payment = order.payment;
        if (payment?.provider === "paystack" && typeof payment.reference === "string" && payment.reference) {
          const reversal = await db.collection("payment_reconciliation").findOne({
            reference: payment.reference,
            provider: "paystack",
            $or: [
              { reversalAfterOrderPaid: true },
              { reason: "webhook_verified_terminal_status_reversed" },
              { observations: { $elemMatch: { status: "reversed" } } }
            ]
          }, { session, projection: { _id: 1 } });
          if (reversal) {
            skippedOrders += 1;
            return;
          }
        }

        const allocationSet = getAllocations(order);
        if (!allocationSet.items.length) {
          skippedOrders += 1;
          return;
        }
        const trackingBySeller = order.sellerDeliveryTracking || {};
        const allocationIdCounts = new Map<string, number>();
        for (const allocation of allocationSet.items) {
          if (typeof allocation.itemId !== "string" || !allocation.itemId) continue;
          allocationIdCounts.set(allocation.itemId, (allocationIdCounts.get(allocation.itemId) || 0) + 1);
        }
        const eligible = allocationSet.items.filter((allocation) =>
          typeof allocation.itemId === "string" &&
          typeof allocation.sellerId === "string" &&
          allocationIdCounts.get(allocation.itemId) === 1 &&
          allocation.payoutStatus === "held_pending_delivery_confirmation" &&
          allocation.deliveryStatus !== "buyer_confirmed" &&
          hasValidDeliveryRecord(trackingBySeller[allocation.sellerId], cutoff)
        );
        if (!eligible.length) return;

        const itemIds = [...new Set(eligible.map((allocation) => String(allocation.itemId)))];
        const allWillBeEligible = allocationSet.items.every((allocation) =>
          TERMINAL_PAYOUT_STATES.includes(String(allocation.payoutStatus || "")) ||
          allocation.payoutStatus === "eligible_pending_settlement" ||
          itemIds.includes(String(allocation.itemId))
        );
        const aggregateStatus = allWillBeEligible
          ? "eligible_pending_settlement"
          : "partially_eligible_pending_settlement";
        const disputeGuard = {
          $and: [
            { $or: [{ "dispute.status": { $exists: false } }, { "dispute.status": { $nin: BLOCKING_DISPUTE_STATES } }] },
            { $or: [{ disputeStatus: { $exists: false } }, { disputeStatus: { $nin: BLOCKING_DISPUTE_STATES } }] }
          ]
        };
        const update = await orders.updateOne({
          _id: order._id,
          "payment.status": "paid",
          status: { $nin: TERMINAL_ORDER_STATES },
          [allocationSet.path]: {
            $elemMatch: {
              itemId: { $in: itemIds },
              payoutStatus: "held_pending_delivery_confirmation"
            }
          },
          ...disputeGuard
        }, {
          $set: {
            "financial.sellerPayoutStatus": aggregateStatus,
            updatedAt: now,
            ...(allWillBeEligible ? { "financial.sellerPayoutEligibleAt": now } : {}),
            [`${allocationSet.path}.$[allocation].payoutStatus`]: "eligible_pending_settlement",
            [`${allocationSet.path}.$[allocation].deliveryStatus`]: "auto_confirmed_after_timeout",
            [`${allocationSet.path}.$[allocation].payoutEligibleAt`]: now
          },
          ...(!allWillBeEligible ? { $unset: { "financial.sellerPayoutEligibleAt": "" } } : {})
        }, {
          session,
          arrayFilters: [{
            "allocation.itemId": { $in: itemIds },
            "allocation.payoutStatus": "held_pending_delivery_confirmation"
          }]
        });
        if (update.modifiedCount !== 1) return;

        await db.collection("financial_ledger").updateOne(
          { orderId: order._id, type: "sale" },
          {
            $set: {
              sellerPayoutStatus: aggregateStatus,
              updatedAt: now,
              ...(allWillBeEligible ? { sellerPayoutEligibleAt: now } : {})
            },
            ...(!allWillBeEligible ? { $unset: { sellerPayoutEligibleAt: "" } } : {}),
            $setOnInsert: { orderId: order._id, type: "sale", createdAt: now }
          },
          { session, upsert: true }
        );
        // Normalize untrusted MongoDB values to the payout helper's typed contract.
        // Invalid IDs are omitted rather than stringified into accidental matches.
        const payoutAllocations = allocationSet.items.map((allocation) => ({
          ...(typeof allocation.itemId === "string" ? { itemId: allocation.itemId } : {}),
          ...(typeof allocation.sellerId === "string" ? { sellerId: allocation.sellerId } : {}),
          ...(typeof allocation.payoutStatus === "string" ? { payoutStatus: allocation.payoutStatus } : {})
        }));
        const eligibleSellerIds = getFullyEligibleSellerIdsAfterConfirmation(payoutAllocations, itemIds);
        await markSellerPayoutsEligibleForSettlement(
          db,
          order._id,
          eligibleSellerIds,
          now,
          session,
          "timeout_fallback"
        );
        changedCount = eligible.length;
      });
      if (changedCount > 0) {
        eligibleAllocations += changedCount;
        processedOrders += 1;
      }
    } catch (error) {
      console.error("Delivery timeout fallback failed for order:", String(candidate._id), error);
      skippedOrders += 1;
    } finally {
      await session.endSession();
    }
  }

  return NextResponse.json({
    ok: true,
    fallbackHours: FALLBACK_HOURS,
    eligibleAllocations,
    processedOrders,
    skippedOrders,
    message: "Delivery-timeout fallback updated payout eligibility only. No payout or transfer was initiated."
  }, { headers: { "Cache-Control": "no-store" } });
}
