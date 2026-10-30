import { NextResponse } from "next/server";
import { getMongoClient } from "@/lib/mongodb";
import { amountToSubunit, calculateOrderPayableTotal, calculateOrderPlatformFee, markOrderPaid, verifyPaystackSignature } from "@/lib/payments";

export async function POST(request: Request) {
  const rawBody = await request.text();
  if (!verifyPaystackSignature(rawBody, request.headers.get("x-paystack-signature"))) {
    return new NextResponse("Unauthorized", { status: 401 });
  }

  let payload: { event?: string; data?: { reference?: string; id?: number } };
  try {
    payload = JSON.parse(rawBody) as typeof payload;
  } catch {
    return new NextResponse("Bad Request", { status: 400 });
  }
  const reference = payload.data?.reference;
  if (payload.event !== "charge.success" || !reference) return NextResponse.json({ ok: true });

  const secret = process.env.PAYSTACK_SECRET_KEY;
  if (!secret) return new NextResponse("Payment service not configured", { status: 503 });
  let verifyResponse: Response;
  try {
    verifyResponse = await fetch(`https://api.paystack.co/transaction/verify/${encodeURIComponent(reference)}`, {
      headers: { Authorization: `Bearer ${secret}` },
      cache: "no-store",
      signal: AbortSignal.timeout(10000)
    });
  } catch {
    // Acknowledge only after provider verification has completed. A 5xx response
    // asks Paystack to retry instead of losing a payment during a temporary outage.
    return NextResponse.json({ ok: false, retryable: true }, { status: 503 });
  }

  if (!verifyResponse.ok) {
    return NextResponse.json({ ok: false, retryable: true }, { status: 503 });
  }
  const verifyPayload = await verifyResponse.json().catch(() => null);
  const data = verifyPayload?.data;
  if (!verifyPayload?.status || data?.status !== "success" ||
      String(data.reference) !== reference || !Number.isFinite(Number(data.amount))) {
    // A signed charge.success event whose provider verification does not yet
    // agree is not final. Return a retryable response and reconcile on retry.
    return NextResponse.json({ ok: false, retryable: true }, { status: 503 });
  }

  const db = (await getMongoClient()).db(process.env.MONGODB_DB || "kejetia_market");
  const order = await db.collection("orders").findOne({ "payment.reference": reference, "payment.provider": "paystack" });
  if (order) {
    if (!["pending_payment", "paid"].includes(String(order.status))) {
      await db.collection("payment_reconciliation").updateOne(
        { reference, provider: "paystack" },
        { $setOnInsert: { reference, provider: "paystack", orderId: order._id, reason: "late_payment_after_order_cancellation", status: "manual_review", detectedAt: new Date() } },
        { upsert: true }
      );
      return NextResponse.json({ ok: true });
    }
    const items = (Array.isArray(order.items) ? order.items : []) as Array<{ unitPrice: number; quantity: number; platformFeeBps?: number }>;
    let expectedTotal: number;
    try {
      expectedTotal = calculateOrderPayableTotal(order as unknown as { subtotal: number; shippingFee?: number; deliveryFee?: number; tax?: number; discount?: number });
    } catch {
      await db.collection("payment_reconciliation").updateOne(
        { reference, provider: "paystack" },
        { $setOnInsert: { reference, provider: "paystack", orderId: order._id, reason: "order_total_calculation_failed", status: "manual_review", detectedAt: new Date() } },
        { upsert: true }
      );
      return NextResponse.json({ ok: true });
    }
    const expectedFee = calculateOrderPlatformFee(items);
    if (Math.round(Number(order.platformFee) * 100) / 100 !== expectedFee ||
        Math.round(Number(order.total) * 100) / 100 !== expectedTotal ||
        Number(data.amount) !== amountToSubunit(expectedTotal) ||
        String(data.currency).toUpperCase() !== String(order.currency).toUpperCase()) {
      await db.collection("payment_reconciliation").updateOne(
        { reference, provider: "paystack" },
        { $setOnInsert: { reference, provider: "paystack", orderId: order._id, reason: "verified_payment_order_totals_mismatch", status: "manual_review", detectedAt: new Date() } },
        { upsert: true }
      );
      return NextResponse.json({ ok: true });
    }
    await markOrderPaid(db, order._id, "paystack", reference, data.id ? String(data.id) : null, Number(order.total), String(order.currency));
  } else {
    const campaigns = db.collection("advertising_campaigns");
    const campaign = await campaigns.findOne({ "payment.reference": reference, "payment.provider": "paystack" });
    if (!campaign) {
      await db.collection("payment_reconciliation").updateOne(
        { reference, provider: "paystack" },
        { $setOnInsert: { reference, provider: "paystack", reason: "verified_payment_reference_not_found", status: "manual_review", detectedAt: new Date() } },
        { upsert: true }
      );
      return NextResponse.json({ ok: true });
    }
    const expectedAmount = amountToSubunit(Number(campaign.payment?.amount));
    if (!Number.isFinite(expectedAmount) || Number(data.amount) !== expectedAmount ||
        String(campaign.payment?.currency || "GHS").toUpperCase() !== String(data.currency).toUpperCase()) {
      await db.collection("payment_reconciliation").updateOne(
        { reference, provider: "paystack" },
        { $setOnInsert: { reference, provider: "paystack", campaignId: campaign._id, reason: "verified_campaign_payment_amount_mismatch", status: "manual_review", detectedAt: new Date() } },
        { upsert: true }
      );
      return NextResponse.json({ ok: true });
    }
    await campaigns.updateOne(
      { _id: campaign._id, "payment.reference": reference, "payment.provider": "paystack", billingStatus: { $ne: "paid" } },
      { $set: { billingStatus: "paid", "payment.status": "paid", "payment.transactionId": String(data.id || ""), "payment.verifiedAt": new Date(), updatedAt: new Date() } }
    );
  }

  // Idempotent order and campaign updates are authoritative; event logging is best-effort.
  try {
    await db.collection("payment_events").updateOne(
      { key: `paystack:${reference}:${payload.event}` },
      { $setOnInsert: { key: `paystack:${reference}:${payload.event}`, provider: "paystack", reference, receivedAt: new Date() } },
      { upsert: true }
    );
  } catch {
    // Do not reverse or suppress a verified payment because event logging failed.
  }
  return NextResponse.json({ ok: true });
}
