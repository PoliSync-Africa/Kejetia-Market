import { NextResponse } from "next/server";
import { ObjectId } from "mongodb";
import { getCurrentUser } from "@/lib/auth";
import { restoreOrderInventory } from "@/lib/marketplace";
import { getMongoClient } from "@/lib/mongodb";
import { createOrderNotification } from "@/lib/order-notifications";

export const dynamic = "force-dynamic";

export async function POST(_request: Request, context: { params: Promise<{ id: string }> }) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "Authentication required." }, { status: 401 });

  const { id } = await context.params;
  if (!ObjectId.isValid(id)) return NextResponse.json({ error: "Order not found." }, { status: 404 });

  const client = await getMongoClient();
  const db = client.db(process.env.MONGODB_DB || "kejetia_market");
  const session = client.startSession();

  let cancelledOrderId = "";
  try {
    await session.withTransaction(async () => {
      const order = await db.collection("orders").findOne({ _id: new ObjectId(id), buyerId: user._id }, { session });
      if (!order) throw new Error("NOT_FOUND");
      cancelledOrderId = order._id.toString();
      // Once a provider reference exists, Paystack may have accepted a payment even
      // while the local order still says pending_payment. Do not release inventory
      // until that transaction is reconciled by the payment flow.
      if (
        order.status !== "pending_payment" ||
        order.payment?.status === "paid" ||
        (typeof order.payment?.reference === "string" && order.payment.reference.trim() !== "") ||
        (typeof order.payment?.provider === "string" && order.payment.provider.trim() !== "")
      ) {
        throw new Error("NOT_CANCELLABLE");
      }

      // Claim cancellation atomically before restoring stock. The reference/provider
      // predicates prevent a concurrent checkout initializer from winning a race.
      const cancellation = await db.collection("orders").updateOne(
        {
          _id: order._id,
          buyerId: user._id,
          status: "pending_payment",
          "payment.status": { $ne: "paid" },
          $and: [
            { $or: [
              { "payment.reference": { $exists: false } },
              { "payment.reference": null },
              { "payment.reference": "" }
            ] },
            { $or: [
              { "payment.provider": { $exists: false } },
              { "payment.provider": null },
              { "payment.provider": "" }
            ] }
          ]
        },
        { $set: { status: "cancelled", "payment.status": "void", updatedAt: new Date() } },
        { session }
      );
      if (cancellation.modifiedCount !== 1) throw new Error("NOT_CANCELLABLE");

      await restoreOrderInventory(db, order._id, session);
    });
    await createOrderNotification(db, {
      recipientId: user._id,
      orderId: cancelledOrderId || id,
      event: "order_cancelled_unpaid",
      title: "Your order was cancelled",
      message: `Your unpaid order ${cancelledOrderId || id} was cancelled and its reserved inventory was restored. No payment was captured.`,
      metadata: { status: "cancelled" }
    });
    return NextResponse.json({ ok: true });
  } catch (error) {
    const code = error instanceof Error ? error.message : "CANCEL_FAILED";
    return NextResponse.json(
      { error: code === "NOT_FOUND" ? "Order not found." : code === "NOT_CANCELLABLE" ? "This order can no longer be cancelled." : "Unable to cancel order." },
      { status: code === "NOT_FOUND" ? 404 : 409 }
    );
  } finally {
    await session.endSession();
  }
}