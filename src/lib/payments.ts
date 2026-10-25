import { createHmac, randomBytes, timingSafeEqual } from "node:crypto";
import type { Db, ObjectId } from "mongodb";

export function makeReference(prefix: string, id: ObjectId) {
  return `${prefix}-${id.toString()}-${randomBytes(5).toString("hex")}`;
}

export function amountToSubunit(amount: number) {
  return Math.round(amount * 100);
}

function safeEqual(a: string | null, b: string | null) {
  if (!a || !b) return false;
  const left = Buffer.from(a);
  const right = Buffer.from(b);
  return left.length === right.length && timingSafeEqual(left, right);
}

export function verifyPaystackSignature(rawBody: string, signature: string | null) {
  const secret = process.env.PAYSTACK_SECRET_KEY;
  if (!secret || !signature) return false;
  const hash = createHmac("sha512", secret).update(rawBody).digest("hex");
  return safeEqual(hash, signature);
}

export function verifyFlutterwaveSignature(rawBody: string, signature: string | null) {
  const secret = process.env.FLW_SECRET_HASH;
  if (!secret || !signature) return false;
  const hash = createHmac("sha256", secret).update(rawBody).digest("base64");
  return safeEqual(hash, signature);
}

export async function markOrderPaid(
  db: Db,
  orderId: ObjectId,
  provider: "paystack" | "flutterwave",
  reference: string,
  providerTransactionId: string | null,
  amount: number,
  currency: string
) {
  const order = await db.collection("orders").findOne({ _id: orderId });
  if (!order) throw new Error("ORDER_NOT_FOUND");
  if (Number(order.total) !== Number(amount) || String(order.currency).toUpperCase() !== currency.toUpperCase()) {
    throw new Error("PAYMENT_MISMATCH");
  }

  // The marketplace fee defaults to 3.7% (370 basis points). A valid deployment
  // override may tune it, but an absent/invalid setting must not silently set fees to zero.
  const configuredBps = Number(process.env.PLATFORM_COMMISSION_BPS);
  const platformFeeBps = process.env.PLATFORM_COMMISSION_BPS?.trim() && Number.isFinite(configuredBps)
    ? Math.max(0, Math.min(10000, Math.round(configuredBps)))
    : 370;
  const feeMultiplier = Math.max(0, Math.min(10000, Number.isFinite(platformFeeBps) ? platformFeeBps : 0)) / 10000;
  const total = Number(order.total);
  const platformFee = Math.round(total * feeMultiplier * 100) / 100;
  const sellerNet = Math.round((total - platformFee) * 100) / 100;

  const result = await db.collection("orders").updateOne(
    { _id: orderId, "payment.status": { $ne: "paid" } },
    {
      $set: {
        status: "paid",
        "payment.status": "paid",
        "payment.provider": provider,
        "payment.reference": reference,
        "payment.transactionId": providerTransactionId,
        "payment.paidAt": new Date(),
        "financial.platformFee": platformFee,
        "financial.platformFeeBps": platformFeeBps,
        "financial.sellerNet": sellerNet,
        updatedAt: new Date()
      }
    }
  );

  if (result.modifiedCount === 1) {
    await db.collection("financial_ledger").insertOne({
      orderId,
      type: "sale",
      provider,
      reference,
      gross: total,
      platformFee,
      platformFeeBps,
      platformFeeRate: platformFeeBps / 100,
      sellerNet,
      currency: order.currency,
      createdAt: new Date()
    });
  }
  return { alreadyPaid: result.modifiedCount === 0 };
}
