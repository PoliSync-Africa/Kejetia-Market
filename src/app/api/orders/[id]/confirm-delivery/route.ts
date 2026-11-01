import { NextResponse } from "next/server";
import { ObjectId } from "mongodb";
import { getCurrentUser } from "@/lib/auth";
import { getMongoClient } from "@/lib/mongodb";

type SellerTracking = { status?: string };
type OrderForConfirmation = {
  _id: ObjectId;
  buyerId: ObjectId;
  status?: string;
  payment?: { status?: string };
  items?: Array<{ sellerId?: string }>;
  sellerDeliveryTracking?: Record<string, SellerTracking>;
  dispute?: { status?: string };
  disputeStatus?: string;
  deliveryConfirmation?: { status?: string; confirmedAt?: Date };
  financial?: { sellerPayoutStatus?: string };
};

export const dynamic = "force-dynamic";

const BLOCKING_DISPUTE_STATES = new Set(["open", "pending", "under_review", "escalated"]);

export async function POST(_request: Request, context: { params: Promise<{ id: string }> }) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "Authentication required." }, { status: 401 });

  const { id } = await context.params;
  if (!ObjectId.isValid(id)) return NextResponse.json({ error: "Order not found." }, { status: 404 });

  const db = (await getMongoClient()).db(process.env.MONGODB_DB || "kejetia_market");
  const orders = db.collection<OrderForConfirmation>("orders");
  const orderId = new ObjectId(id);
  const order = await orders.findOne({ _id: orderId, buyerId: user._id });
  if (!order) return NextResponse.json({ error: "Order not found." }, { status: 404 });
  if (order.payment?.status !== "paid") {
    return NextResponse.json({ error: "Delivery can only be confirmed for a verified paid order." }, { status: 409 });
  }

  const sellerIds = [...new Set((order.items || [])
    .map((item) => item.sellerId)
    .filter((sellerId): sellerId is string => typeof sellerId === "string" && sellerId.length > 0))];
  if (!sellerIds.length || sellerIds.some((sellerId) => order.sellerDeliveryTracking?.[sellerId]?.status !== "delivered")) {
    return NextResponse.json({ error: "All sellers must record delivery before you can confirm receipt." }, { status: 409 });
  }

  const disputeState = String(order.dispute?.status || order.disputeStatus || "").toLowerCase();
  if (BLOCKING_DISPUTE_STATES.has(disputeState)) {
    return NextResponse.json({ error: "Payout eligibility is blocked while this order has an active dispute." }, { status: 409 });
  }

  const now = new Date();
  const result = await orders.updateOne(
    {
      _id: orderId,
      buyerId: user._id,
      status: "delivered",
      "payment.status": "paid",
      "financial.sellerPayoutStatus": { $nin: ["released", "transferred", "cancelled"] },
      $and: [
        { $or: [
          { "dispute.status": { $exists: false } },
          { "dispute.status": { $nin: ["open", "pending", "under_review", "escalated"] } }
        ] },
        { $or: [
          { disputeStatus: { $exists: false } },
          { disputeStatus: { $nin: ["open", "pending", "under_review", "escalated"] } }
        ] }
      ]
    },
    {
      $set: {
        "deliveryConfirmation.status": "buyer_confirmed",
        "deliveryConfirmation.confirmedAt": now,
        "deliveryConfirmation.confirmedBy": user._id,
        "financial.sellerPayoutStatus": "eligible_pending_settlement",
        "financial.sellerPayoutEligibleAt": now,
        updatedAt: now
      }
    }
  );

  if (result.modifiedCount !== 1) {
    const latest = await orders.findOne({ _id: orderId, buyerId: user._id });
    if (latest?.deliveryConfirmation?.status === "buyer_confirmed" &&
        latest?.financial?.sellerPayoutStatus === "eligible_pending_settlement") {
      return NextResponse.json({ ok: true, confirmed: true, payoutStatus: "eligible_pending_settlement", message: "Delivery was already confirmed. Payout remains pending settlement." });
    }
    return NextResponse.json({ error: "Order changed or is not eligible for delivery confirmation. Refresh and try again." }, { status: 409 });
  }

  // This records eligibility only; it does not initiate or claim a payment transfer.
  await db.collection("financial_ledger").updateOne(
    { orderId, type: "sale" },
    {
      $set: {
        sellerPayoutStatus: "eligible_pending_settlement",
        sellerPayoutEligibleAt: now,
        deliveryConfirmedAt: now,
        updatedAt: now
      }
    }
  );

  return NextResponse.json({
    ok: true,
    confirmed: true,
    confirmedAt: now.toISOString(),
    payoutStatus: "eligible_pending_settlement",
    message: "Delivery confirmed. Seller payout is eligible for controlled settlement; no transfer has been made."
  }, { headers: { "Cache-Control": "no-store" } });
}
