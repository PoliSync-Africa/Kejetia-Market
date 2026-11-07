import { NextResponse } from "next/server";
import { ObjectId } from "mongodb";
import { getCurrentUser } from "@/lib/auth";
import { getMongoClient } from "@/lib/mongodb";
import { readJsonObjectLimited } from "@/lib/limited-json";
import { createOrderNotification } from "@/lib/order-notifications";

export const dynamic = "force-dynamic";

const DISPUTE_REASONS = [
  "item_not_received",
  "damaged_or_defective",
  "wrong_item",
  "seller_issue",
  "payment_or_refund",
  "other"
] as const;

const ACTIVE_DISPUTE_STATES = ["open", "pending", "under_review", "escalated"];

export async function POST(request: Request, context: { params: Promise<{ id: string }> }) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "Sign in to open an order dispute." }, { status: 401 });

  const { id } = await context.params;
  if (!ObjectId.isValid(id)) return NextResponse.json({ error: "Order not found." }, { status: 404 });

  const parsed = await readJsonObjectLimited(request, 16 * 1024);
  if (parsed.kind === "too_large") {
    return NextResponse.json({ error: "Request body is too large." }, { status: 413, headers: { "Cache-Control": "no-store" } });
  }
  if (parsed.kind !== "ok" || !parsed.value || typeof parsed.value !== "object" || Array.isArray(parsed.value)) {
    return NextResponse.json({ error: "Provide a valid dispute reason and description." }, { status: 400 });
  }

  const body = parsed.value as Record<string, unknown>;
  const reason = typeof body.reason === "string" ? body.reason : "";
  const description = typeof body.description === "string" ? body.description.trim() : "";
  if (!(DISPUTE_REASONS as readonly string[]).includes(reason)) {
    return NextResponse.json({ error: "Choose a valid dispute reason." }, { status: 400 });
  }
  if (description.length < 20 || description.length > 2000) {
    return NextResponse.json({ error: "Describe the issue in 20 to 2,000 characters." }, { status: 400 });
  }

  const client = await getMongoClient();
  const db = client.db(process.env.MONGODB_DB || "kejetia_market");
  const orders = db.collection("orders");
  const orderId = new ObjectId(id);
  const caseId = new ObjectId();
  const now = new Date();
  let sellerIds: ObjectId[] = [];
  let conflict = false;
  const session = client.startSession();

  try {
    await session.withTransaction(async () => {
      conflict = false;
      const order = await orders.findOne({ _id: orderId, buyerId: user._id }, { session });
      if (!order) throw new Error("ORDER_NOT_FOUND");
      if (order.payment?.status !== "paid") throw new Error("PAYMENT_NOT_CONFIRMED");
      if (["cancelled", "refunded"].includes(String(order.status || ""))) throw new Error("ORDER_TERMINAL");
      const currentDisputeStatus = String(order.dispute?.status || order.disputeStatus || "").toLowerCase();
      if (ACTIVE_DISPUTE_STATES.includes(currentDisputeStatus)) throw new Error("DISPUTE_ALREADY_OPEN");

      sellerIds = [...new Set((Array.isArray(order.items) ? order.items : [])
        .map((item: Record<string, unknown>) => String(item.sellerId || ""))
        .filter((sellerId: string) => ObjectId.isValid(sellerId)))].map((sellerId) => new ObjectId(sellerId));

      const updated = await orders.updateOne(
        {
          _id: orderId,
          buyerId: user._id,
          updatedAt: order.updatedAt ?? null,
          "payment.status": "paid",
          status: { $nin: ["cancelled", "refunded"] },
          $and: [
            { $or: [{ "dispute.status": { $exists: false } }, { "dispute.status": { $nin: ACTIVE_DISPUTE_STATES } }] },
            { $or: [{ disputeStatus: { $exists: false } }, { disputeStatus: { $nin: ACTIVE_DISPUTE_STATES } }] }
          ]
        },
        {
          $set: {
            dispute: {
              caseId,
              status: "open",
              reason,
              description,
              openedAt: now,
              openedBy: user._id,
              updatedAt: now
            },
            disputeStatus: "open",
            updatedAt: now
          }
        },
        { session }
      );
      if (updated.modifiedCount !== 1) {
        conflict = true;
        return;
      }

      await db.collection("order_disputes").insertOne({
        _id: caseId,
        orderId,
        buyerId: user._id,
        sellerIds,
        reason,
        description,
        status: "open",
        createdAt: now,
        updatedAt: now,
        history: [{ status: "open", actorId: user._id, note: "Buyer opened an order dispute.", createdAt: now }]
      }, { session });

      await db.collection("admin_audit_log").insertOne({
        actorId: user._id,
        actorType: "buyer",
        action: "order_dispute_opened",
        targetType: "order",
        targetId: orderId,
        caseId,
        reason,
        createdAt: now
      }, { session });
    });
  } catch (error) {
    const code = error instanceof Error ? error.message : "";
    const responses: Record<string, { status: number; error: string }> = {
      ORDER_NOT_FOUND: { status: 404, error: "Order not found." },
      PAYMENT_NOT_CONFIRMED: { status: 409, error: "A dispute can be opened after payment is verified." },
      ORDER_TERMINAL: { status: 409, error: "A cancelled or refunded order cannot open a new dispute." },
      DISPUTE_ALREADY_OPEN: { status: 409, error: "This order already has an active dispute. Use the existing case to follow up." }
    };
    const response = responses[code];
    if (response) return NextResponse.json({ error: response.error }, { status: response.status, headers: { "Cache-Control": "no-store" } });
    console.error("Failed to open order dispute:", error);
    return NextResponse.json({ error: "The dispute could not be saved safely. Please retry or contact support." }, { status: 503, headers: { "Cache-Control": "no-store" } });
  } finally {
    await session.endSession();
  }

  if (conflict) return NextResponse.json({ error: "The order changed while the dispute was being opened. Refresh and try again." }, { status: 409 });

  for (const sellerId of sellerIds) {
    try {
      await createOrderNotification(db, {
        recipientId: sellerId,
        orderId: id,
        event: `order_dispute_opened_${caseId.toString()}`,
        title: "Buyer opened an order dispute",
        message: `A buyer opened a dispute for order ${id}. Seller payout eligibility is paused while the case is active.`,
        metadata: { caseId: caseId.toString(), reason, status: "open" }
      });
    } catch (error) {
      // The case and payout-blocking order state are committed; a notification
      // delivery failure must not roll back or hide the dispute.
      console.error("Dispute notification failed:", error);
    }
  }

  return NextResponse.json({
    ok: true,
    dispute: { id: caseId.toString(), status: "open", reason, openedAt: now.toISOString() },
    message: "Your dispute is open. Seller payout eligibility is paused while the case is reviewed."
  }, { status: 201, headers: { "Cache-Control": "no-store" } });
}
