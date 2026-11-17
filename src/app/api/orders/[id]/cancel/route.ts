import { NextResponse } from "next/server";
import { ObjectId } from "mongodb";
import { getCurrentUser } from "@/lib/auth";
import { restoreOrderInventory } from "@/lib/marketplace";
import { getDatabase, getMongoClient } from "@/lib/mongodb";
import { createOrderNotification } from "@/lib/order-notifications";
import { amountToSubunit, calculateOrderPayableTotal } from "@/lib/payments";

export const dynamic = "force-dynamic";

type FlutterwaveOrder = { payment?: { provider?: string; reference?: string }; subtotal: number; shippingFee?: number; deliveryFee?: number; tax?: number; discount?: number; currency?: string };

async function hasDefinitivelyFailedFlutterwavePayment(order: FlutterwaveOrder) {
  const payment = order.payment as { provider?: string; reference?: string } | undefined;
  const reference = payment?.reference;
  const secret = process.env.FLW_SECRET_KEY;
  if (payment?.provider !== "flutterwave" || typeof reference !== "string" || !reference || !secret) return false;
  try {
    const response = await fetch("https://api.flutterwave.com/v3/transactions/verify_by_reference?tx_ref=" + encodeURIComponent(reference), {
      headers: { Authorization: \`Bearer \${secret}\` },
      cache: "no-store",
      signal: AbortSignal.timeout(10_000)
    });
    const payload = await response.json().catch(() => null);
    const data = payload?.data;
    if (!response.ok || payload?.status !== "success" || String(data?.tx_ref || "") !== reference) return false;
    let expectedTotal: number;
    try {
      expectedTotal = calculateOrderPayableTotal(order as { subtotal: number; shippingFee?: number; deliveryFee?: number; tax?: number; discount?: number });
    } catch {
      return false;
    }
    if (String(data?.currency || "").toUpperCase() !== String(order.currency || "GHS").toUpperCase() ||
        !Number.isFinite(Number(data?.amount)) ||
        Math.round(Number(data.amount) * 100) !== amountToSubunit(expectedTotal)) return false;
    return ["failed", "abandoned", "cancelled", "expired"].includes(String(data?.status || "").toLowerCase());
  } catch {
    return false;
  }
}

export async function POST(_request: Request, context: { params: Promise<{ id: string }> }) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "Authentication required." }, { status: 401 });

  const { id } = await context.params;
  if (!ObjectId.isValid(id)) return NextResponse.json({ error: "Order not found." }, { status: 404 });

  const db = await getDatabase();
  const preflightOrder = await db.collection("orders").findOne({ _id: new ObjectId(id), buyerId: user._id });
  if (!preflightOrder) return NextResponse.json({ error: "Order not found." }, { status: 404 });
  const preflightPayment = preflightOrder.payment as { provider?: string; reference?: string } | undefined;
  const hasReference = typeof preflightPayment?.reference === "string" && preflightPayment.reference.trim() !== "";
  const hasProvider = typeof preflightPayment?.provider === "string" && preflightPayment.provider.trim() !== "";
  const safeFlutterwaveCancellation = hasReference && preflightPayment?.provider === "flutterwave" &&
    await hasDefinitivelyFailedFlutterwavePayment(preflightOrder as unknown as FlutterwaveOrder);
  if ((hasReference || hasProvider) && !safeFlutterwaveCancellation) {
    return NextResponse.json({ error: "This payment is still unresolved or may have succeeded. Verify or reconcile it before cancelling; inventory remains reserved." }, { status: 409 });
  }

  const client = await getMongoClient();
  const session = client.startSession();
  let cancelledOrderId = "";
  try {
    await session.withTransaction(async () => {
      const order = await db.collection("orders").findOne({ _id: new ObjectId(id), buyerId: user._id }, { session });
      if (!order) throw new Error("NOT_FOUND");
      cancelledOrderId = order._id.toString();
      if (order.status !== "pending_payment" || order.payment?.status === "paid") throw new Error("NOT_CANCELLABLE");

      const filter: Record<string, unknown> = {
        _id: order._id,
        buyerId: user._id,
        status: "pending_payment",
        "payment.status": { $ne: "paid" }
      };
      if (safeFlutterwaveCancellation && preflightPayment?.reference) {
        filter["payment.provider"] = "flutterwave";
        filter["payment.reference"] = preflightPayment.reference;
      } else {
        filter.$and = [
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
        ];
      }
      const cancellation = await db.collection("orders").updateOne(
        filter,
        { $set: { status: "cancelled", "payment.status": "void", cancellationReason: "buyer_cancelled_unpaid", updatedAt: new Date() } },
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
      message: \`Your unpaid order \${cancelledOrderId || id} was cancelled and its reserved inventory was restored. No successful payment was confirmed.\`,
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
