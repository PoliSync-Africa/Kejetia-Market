import { NextResponse } from "next/server";
import { ObjectId } from "mongodb";
import { getCurrentUser } from "@/lib/auth";
import { amountToSubunit, calculateOrderPayableTotal, calculateOrderPlatformFee, markOrderPaid } from "@/lib/payments";
import { getMongoClient } from "@/lib/mongodb";

export const dynamic = "force-dynamic";

const MAX_VERIFY_REQUEST_BYTES = 8 * 1024;

type LimitedJsonResult =
  | { kind: "ok"; value: unknown }
  | { kind: "too_large" }
  | { kind: "invalid" };

async function readJsonBodyLimited(request: Request): Promise<LimitedJsonResult> {
  const lengthHeader = request.headers.get("content-length");
  if (lengthHeader !== null) {
    const length = Number(lengthHeader);
    if (Number.isFinite(length) && length > MAX_VERIFY_REQUEST_BYTES) {
      return { kind: "too_large" };
    }
  }

  if (!request.body) return { kind: "invalid" };
  const reader = request.body.getReader();
  const chunks: Uint8Array[] = [];
  let totalBytes = 0;

  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      if (!value) continue;
      totalBytes += value.byteLength;
      if (totalBytes > MAX_VERIFY_REQUEST_BYTES) {
        await reader.cancel().catch(() => undefined);
        return { kind: "too_large" };
      }
      chunks.push(value);
    }
  } catch {
    return { kind: "invalid" };
  } finally {
    reader.releaseLock();
  }

  const bytes = new Uint8Array(totalBytes);
  let offset = 0;
  for (const chunk of chunks) {
    bytes.set(chunk, offset);
    offset += chunk.byteLength;
  }

  try {
    return { kind: "ok", value: JSON.parse(new TextDecoder().decode(bytes)) };
  } catch {
    return { kind: "invalid" };
  }
}

export async function POST(request: Request) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "Authentication required." }, { status: 401 });
  if (!process.env.PAYSTACK_SECRET_KEY) return NextResponse.json({ error: "Paystack is not configured." }, { status: 503 });

  const parsedBody = await readJsonBodyLimited(request);
  if (parsedBody.kind === "too_large") {
    return NextResponse.json({ error: "Payment verification request is too large." }, { status: 413 });
  }
  if (parsedBody.kind !== "ok") {
    return NextResponse.json({ error: "Request body must contain valid JSON." }, { status: 400 });
  }
  const body = parsedBody.value as { reference?: unknown; orderId?: unknown } | null;
  const reference = typeof body?.reference === "string" ? body.reference.trim() : "";
  const orderId = typeof body?.orderId === "string" ? body.orderId : "";
  if (!reference || !ObjectId.isValid(orderId)) return NextResponse.json({ error: "reference and orderId are required." }, { status: 400 });

  const db = (await getMongoClient()).db(process.env.MONGODB_DB || "kejetia_market");
  const order = await db.collection("orders").findOne({ _id: new ObjectId(orderId), buyerId: user._id });
  if (!order || order.payment?.reference !== reference) return NextResponse.json({ error: "Payment reference does not match the order." }, { status: 409 });

  let response: Response;
  let payload: {
    status?: boolean;
    data?: {
      status?: string;
      reference?: string;
      amount?: number | string;
      currency?: string;
      id?: string | number;
    };
  } | null;

  try {
    response = await fetch(`https://api.paystack.co/transaction/verify/${encodeURIComponent(reference)}`, {
      headers: { Authorization: `Bearer ${process.env.PAYSTACK_SECRET_KEY}` },
      cache: "no-store",
      signal: AbortSignal.timeout(10_000)
    });
    payload = await response.json().catch(() => null);
  } catch {
    return NextResponse.json(
      { error: "Unable to verify payment with Paystack right now. No order state was changed; please retry verification." },
      { status: 502 }
    );
  }

  const data = payload?.data;
  if (!response.ok || !payload?.status || data?.status !== "success") {
    return NextResponse.json({ paid: false, status: data?.status || "unverified" }, { status: 409 });
  }

  // A successful response must include Paystack's transaction ID before the
  // order is marked paid; do not persist the string "undefined" as an ID.
  const transactionId = Number(data.id);
  if (!Number.isSafeInteger(transactionId) || transactionId <= 0) {
    return NextResponse.json({ error: "Paystack returned an invalid transaction ID. Payment needs verification before the order can be marked paid." }, { status: 409 });
  }

  const expectedFee = calculateOrderPlatformFee(Array.isArray(order.items) ? order.items : []);
  let expectedTotal: number;
  try { expectedTotal = calculateOrderPayableTotal(order as unknown as { subtotal: number; shippingFee?: number; deliveryFee?: number; tax?: number; discount?: number }); } catch { return NextResponse.json({ error: "Order totals are invalid." }, { status: 409 }); }
  const expectedAmount = amountToSubunit(expectedTotal);
  const verifiedAmount = Number(data.amount);
  if (
    Math.round(Number(order.platformFee) * 100) / 100 !== expectedFee ||
    Math.round(Number(order.total) * 100) / 100 !== expectedTotal ||
    String(data.reference) !== reference ||
    !Number.isSafeInteger(expectedAmount) || expectedAmount <= 0 ||
    !Number.isSafeInteger(verifiedAmount) || verifiedAmount <= 0 ||
    verifiedAmount !== expectedAmount ||
    String(data.currency).toUpperCase() !== String(order.currency).toUpperCase()
  ) {
    return NextResponse.json({ error: "Payment details do not match the order." }, { status: 409 });
  }

  if (!["pending_payment", "paid"].includes(String(order.status))) {
    await db.collection("payment_reconciliation").updateOne(
      { reference, provider: "paystack" },
      { $setOnInsert: { reference, provider: "paystack", orderId: order._id, reason: "late_payment_after_order_cancellation", status: "manual_review", detectedAt: new Date() } },
      { upsert: true }
    );
    return NextResponse.json({ error: "Payment was received after this order was cancelled or expired. It has been flagged for manual reconciliation; do not pay again." }, { status: 409 });
  }
  try {
    await markOrderPaid(db, order._id, "paystack", reference, String(transactionId), Number(order.total), String(order.currency));
  } catch (error) {
    const code = error instanceof Error ? error.message : "PAYMENT_STATE_UNCONFIRMED";
    if (["ORDER_NOT_PAYABLE", "PAYMENT_PROVIDER_NOT_ALLOWED", "PAYMENT_REFERENCE_MISMATCH", "PAYMENT_MISMATCH"].includes(code)) {
      await db.collection("payment_reconciliation").updateOne(
        { reference, provider: "paystack" },
        {
          $setOnInsert: {
            reference,
            provider: "paystack",
            orderId: order._id,
            reason: "verified_payment_could_not_be_applied_to_order",
            status: "manual_review",
            detectedAt: new Date()
          }
        },
        { upsert: true }
      );
      return NextResponse.json({ error: "Paystack confirms payment, but the order state changed or no longer matches. The payment has been flagged for manual reconciliation; do not pay again." }, { status: 409 });
    }
    throw error;
  }
  return NextResponse.json({ paid: true, orderId: order._id.toString(), status: "paid" });
}
