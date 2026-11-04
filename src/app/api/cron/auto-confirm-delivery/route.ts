import { timingSafeEqual } from "node:crypto";
import { NextResponse } from "next/server";
import { ObjectId } from "mongodb";
import { getMongoClient } from "@/lib/mongodb";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";
export const maxDuration = 120;

const FALLBACK_HOURS = 24;
const BLOCKING_DISPUTE_STATES = ["open", "pending", "under_review", "escalated"];
const TERMINAL_ORDER_STATES = ["cancelled", "refunded"];
const TERMINAL_PAYOUT_STATES = ["released", "transferred", "cancelled"];
const REQUIRED_DELIVERY_FIELDS = ["senderName", "senderPhone", "vehicle", "deliveryTime", "from", "to"] as const;

function authorized(request: Request) {
  const secret = process.env.CRON_SECRET?.trim();
  const supplied = request.headers.get("authorization") || "";
  if (!secret || !supplied.startsWith("Bearer ")) return false;
  const expected = Buffer.from(secret);
  const actual = Buffer.from(supplied.slice(7).trim());
  return expected.length === actual.length && timingSafeEqual(expected, actual);
}

function hasValidDeliveryRecord(tracking: any, cutoff: Date) {
  if (!tracking || tracking.status !== "delivered") return false;
  const deliveredAt = tracking.updatedAt ? new Date(tracking.updatedAt) : null;
  if (!deliveredAt || Number.isNaN(deliveredAt.getTime()) || deliveredAt > cutoff) return false;
  return REQUIRED_DELIVERY_FIELDS.every((field) =>
    typeof tracking[field] === "string" && tracking[field].trim().length > 0
  );
}

function hasActiveDispute(order: any) {
  const status = String(order.dispute?.status || order.disputeStatus || "").toLowerCase();
  return BLOCKING_DISPUTE_STATES.includes(status) ||
    BLOCKING_DISPUTE_STATES.includes(String(order.dispute?.status || "").toLowerCase()) ||
    BLOCKING_DISPUTE_STATES.includes(String(order.disputeStatus || "").toLowerCase());
}

function getAllocations(order: any) {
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
  const orders = db.collection("orders");
  const candidates = await orders.find({
    "payment.status": "paid",
    status: { $nin: TERMINAL_ORDER_STATES },
    $or: [
      { "financial.itemAllocations.payoutStatus": "held_pending_delivery_confirmation" },
      { "financial.allocations.items.payoutStatus": "held_pending_delivery_confirmation" }
    ]
  }).sort({ updatedAt: 1 }).limit(100).toArray();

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

        const payment = order.payment as { provider?: string; reference?: string } | undefined;
        if (payment?.provider === "paystack" && payment.reference) {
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
        const eligible = allocationSet.items.filter((allocation: any) =>
          typeof allocation.itemId === "string" &&
          typeof allocation.sellerId === "string" &&
          allocation.payoutStatus === "held_pending_delivery_confirmation" &&
          allocation.deliveryStatus !== "buyer_confirmed" &&
          hasValidDeliveryRecord(trackingBySeller[allocation.sellerId], cutoff)
        );
        if (!eligible.length) return;

        const itemIds = [...new Set(eligible.map((allocation: any) => allocation.itemId))];
        const allWillBeEligible = allocationSet.items.every((allocation: any) =>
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
