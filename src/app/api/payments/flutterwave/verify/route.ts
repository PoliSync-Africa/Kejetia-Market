import { NextResponse } from "next/server";
import { ObjectId } from "mongodb";
import { readJsonBodyLimited } from "@/lib/limited-json";
import { getCurrentUser } from "@/lib/auth";
import { amountToSubunit, calculateOrderPayableTotal, calculateOrderPlatformFee, markOrderPaid } from "@/lib/payments";
import { getDatabase } from "@/lib/mongodb";

export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "Authentication required." }, { status: 401 });
  const secret = process.env.FLW_SECRET_KEY;
  if (!secret) return NextResponse.json({ error: "Flutterwave is not configured." }, { status: 503 });

  const parsed = await readJsonBodyLimited(request, 16 * 1024);
  if (parsed.kind === "too_large") return NextResponse.json({ error: "Request body is too large." }, { status: 413, headers: { "Cache-Control": "no-store" } });
  if (parsed.kind !== "ok" || !parsed.value || typeof parsed.value !== "object" || Array.isArray(parsed.value)) {
    return NextResponse.json({ error: "Invalid request body." }, { status: 400, headers: { "Cache-Control": "no-store" } });
  }
  const body = parsed.value as Record<string, unknown>;
  const orderId = typeof body.orderId === "string" ? body.orderId : "";
  const reference = typeof body.reference === "string" ? body.reference.trim() : "";
  if (!ObjectId.isValid(orderId) || !reference) return NextResponse.json({ error: "Valid orderId and reference are required." }, { status: 400 });

  const db = await getDatabase();
  const order = await db.collection("orders").findOne({ _id: new ObjectId(orderId), buyerId: user._id });
  if (!order || order.payment?.provider !== "flutterwave" || order.payment?.reference !== reference) {
    return NextResponse.json({ error: "Flutterwave payment reference does not match this order." }, { status: 409 });
  }

  let response: Response;
  let payload: { status?: string; message?: string; data?: { status?: string; tx_ref?: string; amount?: number | string; currency?: string; id?: number | string } } | null;
  try {
    response = await fetch("https://api.flutterwave.com/v3/transactions/verify_by_reference?tx_ref=" + encodeURIComponent(reference), {
      headers: { Authorization: `Bearer ${secret}` },
      cache: "no-store",
      signal: AbortSignal.timeout(10_000)
    });
    payload = await response.json().catch(() => null);
  } catch {
    return NextResponse.json({ error: "Unable to verify payment with Flutterwave right now. No order state was changed; retry verification." }, { status: 502 });
  }

  const data = payload?.data;
  if (!response.ok || payload?.status !== "success" || String(data?.status || "").toLowerCase() !== "successful") {
    return NextResponse.json({ paid: false, status: data?.status || "unverified" }, { status: 409 });
  }
  const transactionId = Number(data?.id);
  if (!Number.isSafeInteger(transactionId) || transactionId <= 0) {
    return NextResponse.json({ error: "Flutterwave returned an invalid transaction ID. Payment requires reconciliation." }, { status: 409 });
  }

  let expectedTotal: number;
  try {
    expectedTotal = calculateOrderPayableTotal(order as unknown as { subtotal: number; shippingFee?: number; deliveryFee?: number; tax?: number; discount?: number });
  } catch {
    return NextResponse.json({ error: "Order totals are invalid." }, { status: 409 });
  }
  const items = (Array.isArray(order.items) ? order.items : []) as Array<{ unitPrice: number; quantity: number; platformFeeBps?: number }>;
  const savedFeeBps = order.platformFeeBps == null ? undefined : Number(order.platformFeeBps);
  const expectedFee = calculateOrderPlatformFee(items, savedFeeBps);
  const verifiedAmount = Number(data?.amount);
  const expectedAmount = amountToSubunit(expectedTotal);
  if (String(data?.tx_ref || "") !== reference ||
      String(data?.currency || "").toUpperCase() !== String(order.currency || "GHS").toUpperCase() ||
      !Number.isFinite(verifiedAmount) || verifiedAmount <= 0 ||
      Math.round(verifiedAmount * 100) !== expectedAmount ||
      Math.round(Number(order.platformFee) * 100) / 100 !== expectedFee ||
      Math.round(Number(order.total) * 100) / 100 !== expectedTotal) {
    return NextResponse.json({ error: "Verified Flutterwave payment details do not match this order." }, { status: 409 });
  }
  if (!["pending_payment", "paid"].includes(String(order.status))) {
    await db.collection("payment_reconciliation").updateOne(
      { reference, provider: "flutterwave" },
      { $setOnInsert: { reference, provider: "flutterwave", orderId: order._id, reason: "late_payment_after_order_cancellation", status: "manual_review", detectedAt: new Date() } },
      { upsert: true }
    );
    return NextResponse.json({ error: "Payment arrived after cancellation or expiry and was flagged for manual reconciliation. Do not pay again." }, { status: 409 });
  }
  try {
    await markOrderPaid(db, order._id, "flutterwave", reference, String(transactionId), Number(order.total), String(order.currency));
  } catch (error) {
    const code = error instanceof Error ? error.message : "PAYMENT_STATE_UNCONFIRMED";
    if (["ORDER_NOT_PAYABLE", "PAYMENT_PROVIDER_NOT_ALLOWED", "PAYMENT_REFERENCE_MISMATCH", "PAYMENT_MISMATCH"].includes(code)) {
      await db.collection("payment_reconciliation").updateOne(
        { reference, provider: "flutterwave" },
        { $setOnInsert: { reference, provider: "flutterwave", orderId: order._id, reason: "verified_payment_could_not_be_applied_to_order", status: "manual_review", detectedAt: new Date() } },
        { upsert: true }
      );
      return NextResponse.json({ error: "Flutterwave confirms payment, but the order state changed. It was flagged for manual reconciliation; do not pay again." }, { status: 409 });
    }
    throw error;
  }
  return NextResponse.json({ paid: true, orderId: order._id.toString(), status: "paid" });
}
