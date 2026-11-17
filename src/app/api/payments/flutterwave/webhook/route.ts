import { NextResponse } from "next/server";
import { getDatabase } from "@/lib/mongodb";
import { amountToSubunit, calculateOrderPayableTotal, calculateOrderPlatformFee, markOrderPaid, verifyFlutterwaveSignature } from "@/lib/payments";

export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  const secret = process.env.FLW_SECRET_KEY;
  if (!secret) return new NextResponse("Flutterwave is not configured", { status: 503 });

  const maxBytes = 256 * 1024;
  const length = Number(request.headers.get("content-length"));
  if (Number.isFinite(length) && length > maxBytes) return new NextResponse("Payload Too Large", { status: 413 });
  const reader = request.body?.getReader();
  if (!reader) return new NextResponse("Bad Request", { status: 400 });
  const chunks: Uint8Array[] = [];
  let size = 0;
  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      size += value.byteLength;
      if (size > maxBytes) { await reader.cancel(); return new NextResponse("Payload Too Large", { status: 413 }); }
      chunks.push(value);
    }
  } catch {
    return new NextResponse("Bad Request", { status: 400 });
  } finally {
    reader.releaseLock();
  }
  const bytes = new Uint8Array(size);
  let offset = 0;
  for (const chunk of chunks) { bytes.set(chunk, offset); offset += chunk.byteLength; }
  const rawBody = new TextDecoder().decode(bytes);
  if (!verifyFlutterwaveSignature(request.headers.get("verif-hash"))) return new NextResponse("Unauthorized", { status: 401 });

  let payload: { event?: string; data?: { id?: number | string; tx_ref?: string; status?: string } };
  try { payload = JSON.parse(rawBody) as typeof payload; } catch { return new NextResponse("Bad Request", { status: 400 }); }
  if (payload.event !== "charge.completed" || !payload.data?.id || !payload.data.tx_ref) {
    return NextResponse.json({ ok: true, ignored: true });
  }

  const reference = String(payload.data.tx_ref).trim();
  const transactionId = Number(payload.data.id);
  if (!reference || !Number.isSafeInteger(transactionId) || transactionId <= 0) return new NextResponse("Invalid transaction reference", { status: 400 });

  let verifyResponse: Response;
  let verifyPayload: { status?: string; data?: { id?: number | string; tx_ref?: string; status?: string; amount?: number | string; currency?: string } } | null;
  try {
    verifyResponse = await fetch("https://api.flutterwave.com/v3/transactions/" + encodeURIComponent(String(transactionId)) + "/verify", {
      headers: { Authorization: `Bearer ${secret}` },
      cache: "no-store",
      signal: AbortSignal.timeout(10_000)
    });
    verifyPayload = await verifyResponse.json().catch(() => null);
  } catch {
    return new NextResponse("Transaction verification temporarily unavailable", { status: 503 });
  }
  // Ask Flutterwave to retry when verification may succeed after an upstream
  // outage. Only definitive responses should be sent to reconciliation below.
  if ([408, 425, 429].includes(verifyResponse.status) || verifyResponse.status >= 500) {
    return new NextResponse("Transaction verification temporarily unavailable", { status: 503 });
  }

  const verified = verifyPayload?.data;
  if (!verifyResponse.ok || verifyPayload?.status !== "success" ||
      String(verified?.status || "").toLowerCase() !== "successful" ||
      String(verified?.tx_ref || "") !== reference ||
      Number(verified?.id) !== transactionId) {
    await dbReconciliation(reference, { reason: "flutterwave_webhook_transaction_verification_failed" });
    return NextResponse.json({ ok: true, manualReview: true });
  }

  const db = await getDatabase();
  const order = await db.collection("orders").findOne({ "payment.reference": reference, "payment.provider": "flutterwave" });
  if (!order) {
    await db.collection("payment_reconciliation").updateOne(
      { reference, provider: "flutterwave" },
      { $setOnInsert: { reference, provider: "flutterwave", reason: "verified_flutterwave_reference_has_no_matching_order", status: "manual_review", detectedAt: new Date() } },
      { upsert: true }
    );
    return NextResponse.json({ ok: true, manualReview: true });
  }
  let expectedTotal: number;
  try {
    expectedTotal = calculateOrderPayableTotal(order as unknown as { subtotal: number; shippingFee?: number; deliveryFee?: number; tax?: number; discount?: number });
  } catch {
    await db.collection("payment_reconciliation").updateOne(
      { reference, provider: "flutterwave" },
      { $setOnInsert: { reference, provider: "flutterwave", orderId: order._id, reason: "invalid_order_totals_during_flutterwave_webhook", status: "manual_review", detectedAt: new Date() } },
      { upsert: true }
    );
    return NextResponse.json({ ok: true, manualReview: true });
  }
  const verifiedAmount = Number(verified?.amount);
  const expectedAmount = amountToSubunit(expectedTotal);
  const items = (Array.isArray(order.items) ? order.items : []) as Array<{ unitPrice: number; quantity: number; platformFeeBps?: number }>;
  const savedFeeBps = order.platformFeeBps == null ? undefined : Number(order.platformFeeBps);
  const expectedFee = calculateOrderPlatformFee(items, savedFeeBps);
  if (!Number.isFinite(verifiedAmount) || Math.round(verifiedAmount * 100) !== expectedAmount ||
      String(verified?.currency || "").toUpperCase() !== String(order.currency || "GHS").toUpperCase() ||
      Math.round(Number(order.total) * 100) / 100 !== expectedTotal ||
      Math.round(Number(order.platformFee) * 100) / 100 !== expectedFee) {
    await db.collection("payment_reconciliation").updateOne(
      { reference, provider: "flutterwave" },
      { $setOnInsert: { reference, provider: "flutterwave", orderId: order._id, reason: "flutterwave_webhook_payment_mismatch", status: "manual_review", detectedAt: new Date() } },
      { upsert: true }
    );
    return NextResponse.json({ ok: true, manualReview: true });
  }
  if (!["pending_payment", "paid"].includes(String(order.status))) {
    await db.collection("payment_reconciliation").updateOne(
      { reference, provider: "flutterwave" },
      { $setOnInsert: { reference, provider: "flutterwave", orderId: order._id, reason: "late_flutterwave_payment_after_order_cancellation", status: "manual_review", detectedAt: new Date() } },
      { upsert: true }
    );
    return NextResponse.json({ ok: true, manualReview: true });
  }
  try {
    await markOrderPaid(db, order._id, "flutterwave", reference, String(transactionId), Number(order.total), String(order.currency));
  } catch (error) {
    const code = error instanceof Error ? error.message : "PAYMENT_STATE_UNCONFIRMED";
    if (!["ORDER_NOT_PAYABLE", "PAYMENT_PROVIDER_NOT_ALLOWED", "PAYMENT_REFERENCE_MISMATCH", "PAYMENT_MISMATCH"].includes(code)) throw error;
    await db.collection("payment_reconciliation").updateOne(
      { reference, provider: "flutterwave" },
      { $setOnInsert: { reference, provider: "flutterwave", orderId: order._id, reason: "flutterwave_payment_could_not_be_applied", status: "manual_review", detectedAt: new Date() } },
      { upsert: true }
    );
    return NextResponse.json({ ok: true, manualReview: true });
  }
  await db.collection("payment_events").updateOne(
    { key: `flutterwave:${reference}:charge.completed` },
    { $setOnInsert: { key: `flutterwave:${reference}:charge.completed`, provider: "flutterwave", reference, receivedAt: new Date() } },
    { upsert: true }
  );
  return NextResponse.json({ ok: true });
}

async function dbReconciliation(reference: string, details: { reason: string }) {
  const db = await getDatabase();
  await db.collection("payment_reconciliation").updateOne(
    { reference, provider: "flutterwave" },
    { $setOnInsert: { reference, provider: "flutterwave", ...details, status: "manual_review", detectedAt: new Date() } },
    { upsert: true }
  );
}
