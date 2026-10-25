import { createHmac, randomBytes, timingSafeEqual } from "node:crypto";
import type { Db, ObjectId } from "mongodb";

export function makeReference(prefix: string, id: ObjectId) {
  return `${prefix}-${id.toString()}-${randomBytes(5).toString("hex")}`;
}

export const DEFAULT_PLATFORM_FEE_BPS = 370; // Fixed platform fee: 3.7% of merchandise subtotal.

export function calculatePlatformFee(subtotal: number, feeBps = DEFAULT_PLATFORM_FEE_BPS) {
  return Math.round(Math.max(0, subtotal) * Math.max(0, Math.min(10000, Math.round(feeBps))) / 10000 * 100) / 100;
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

  // The platform fee is charged to the buyer as a visible line item at checkout.
  // The platform revenue is that separate fee; sellers receive their merchandise subtotal.
  const platformFeeBps = DEFAULT_PLATFORM_FEE_BPS;
  const total = Math.round(Number(order.total) * 100) / 100;
  const subtotal = Math.round(Number(order.subtotal) * 100) / 100;
  const platformFee = calculatePlatformFee(subtotal, platformFeeBps);
  const expectedTotal = Math.round((subtotal + platformFee + Number(order.deliveryFee || 0)) * 100) / 100;
  if (!Number.isFinite(subtotal) || subtotal < 0 || expectedTotal !== total ||
      Math.round(Number(order.platformFee) * 100) / 100 !== platformFee) {
    throw new Error("PAYMENT_MISMATCH");
  }
  const sellerNet = subtotal;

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
