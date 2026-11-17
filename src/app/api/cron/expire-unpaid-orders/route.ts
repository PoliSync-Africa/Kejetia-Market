import { timingSafeEqual } from "node:crypto";
import { NextResponse } from "next/server";
import { getDatabase, getMongoClient } from "@/lib/mongodb";
import { amountToSubunit, calculateOrderPayableTotal, markOrderPaid } from "@/lib/payments";
import { restoreOrderInventory } from "@/lib/marketplace";
import { createOrderNotification } from "@/lib/order-notifications";

export const dynamic = "force-dynamic";
export const maxDuration = 120;

function authorized(request: Request) {
  const secret = process.env.CRON_SECRET?.trim();
  const supplied = request.headers.get("authorization") || "";
  if (!secret || !supplied.startsWith("Bearer ")) return false;
  const token = supplied.slice(7).trim();
  const expected = Buffer.from(secret);
  const actual = Buffer.from(token);
  return expected.length === actual.length && timingSafeEqual(expected, actual);
}

type PaymentLookup =
  | { status: "paid"; provider: "paystack" | "flutterwave"; transactionId: string; amount: number; currency: string }
  | { status: "terminal_failure" | "unknown" };

async function checkPaymentProvider(order: Record<string, unknown>): Promise<PaymentLookup> {
  const payment = order.payment as { provider?: string; reference?: string } | undefined;
  const reference = payment?.reference;
  if (!reference || typeof reference !== "string") return { status: "unknown" };
  const provider = payment?.provider;
  try {
    let response: Response;
    let payload: {
      status?: boolean | string;
      data?: {
        reference?: string;
        tx_ref?: string;
        status?: string;
        amount?: number | string;
        currency?: string;
        id?: number | string;
      };
    } | null;
    if (provider === "paystack") {
      const secret = process.env.PAYSTACK_SECRET_KEY;
      if (!secret) return { status: "unknown" };
      response = await fetch(`https://api.paystack.co/transaction/verify/${encodeURIComponent(reference)}`, {
        headers: { Authorization: `Bearer ${secret}` }, cache: "no-store", signal: AbortSignal.timeout(10000)
      });
      payload = await response.json().catch(() => null);
      const data = payload?.data;
      if (!response.ok || payload?.status !== true || !data || data.reference !== reference) return { status: "unknown" };
      let expectedTotal: number;
      try { expectedTotal = calculateOrderPayableTotal(order as { subtotal: number; shippingFee?: number; deliveryFee?: number; tax?: number; discount?: number }); }
      catch { return { status: "unknown" }; }
      if (Number(data.amount) !== amountToSubunit(expectedTotal) ||
          String(data.currency).toUpperCase() !== String(order.currency || "GHS").toUpperCase()) return { status: "unknown" };
      if (data.status === "success") {
        const transactionId = Number(data.id);
        if (!Number.isSafeInteger(transactionId) || transactionId <= 0) return { status: "unknown" };
        return { status: "paid", provider: "paystack", transactionId: String(transactionId), amount: Number(order.total), currency: String(order.currency || "GHS").toUpperCase() };
      }
      return ["failed", "abandoned", "cancelled", "expired"].includes(String(data.status || "").toLowerCase())
        ? { status: "terminal_failure" } : { status: "unknown" };
    }
    if (provider === "flutterwave") {
      const secret = process.env.FLW_SECRET_KEY;
      if (!secret) return { status: "unknown" };
      response = await fetch("https://api.flutterwave.com/v3/transactions/verify_by_reference?tx_ref=" + encodeURIComponent(reference), {
        headers: { Authorization: `Bearer ${secret}` }, cache: "no-store", signal: AbortSignal.timeout(10000)
      });
      payload = await response.json().catch(() => null);
      const data = payload?.data;
      if (!response.ok || payload?.status !== "success" || !data || String(data.tx_ref || "") !== reference) return { status: "unknown" };
      let expectedTotal: number;
      try { expectedTotal = calculateOrderPayableTotal(order as { subtotal: number; shippingFee?: number; deliveryFee?: number; tax?: number; discount?: number }); }
      catch { return { status: "unknown" }; }
      if (!Number.isFinite(Number(data.amount)) || Math.round(Number(data.amount) * 100) !== amountToSubunit(expectedTotal) ||
          String(data.currency || "").toUpperCase() !== String(order.currency || "GHS").toUpperCase()) return { status: "unknown" };
      if (String(data.status || "").toLowerCase() === "successful") {
        const transactionId = Number(data.id);
        if (!Number.isSafeInteger(transactionId) || transactionId <= 0) return { status: "unknown" };
        return { status: "paid", provider: "flutterwave", transactionId: String(transactionId), amount: Number(order.total), currency: String(order.currency || "GHS").toUpperCase() };
      }
      return ["failed", "abandoned", "cancelled", "expired"].includes(String(data.status || "").toLowerCase())
        ? { status: "terminal_failure" } : { status: "unknown" };
    }
    return { status: "unknown" };
  } catch {
    return { status: "unknown" };
  }
}
export async function POST(request: Request) {
  if (!process.env.CRON_SECRET) {
    return NextResponse.json({ error: "Scheduled expiry is not configured." }, { status: 503 });
  }
  if (!authorized(request)) return NextResponse.json({ error: "Unauthorized." }, { status: 401 });

  const expiryHours = Math.max(24, Number.parseInt(process.env.UNPAID_ORDER_EXPIRY_HOURS || "24", 10) || 24);
  const cutoff = new Date(Date.now() - expiryHours * 60 * 60 * 1000);
  const db = await getDatabase();
  const candidates = await db.collection("orders")
    .find({
      status: "pending_payment",
      createdAt: { $lte: cutoff },
      inventoryRestored: { $ne: true },
      "payment.status": { $ne: "paid" },
      // Keep manual-review orders out of each bounded batch until their retry
      // time arrives. Legacy review markers without a retry timestamp are eligible
      // once so they cannot remain stranded forever.
      $or: [
        { "payment.expiryReviewRequired": { $ne: true } },
        {
          "payment.expiryReviewRequired": true,
          $or: [
            { "payment.expiryReviewRetryAfter": { $lte: new Date() } },
            { "payment.expiryReviewRetryAfter": { $exists: false } }
          ]
        }
      ]
    })
    .sort({ createdAt: 1 })
    .limit(100)
    .toArray();

  let expired = 0;
  let skipped = 0;
  for (const candidate of candidates) {
    const payment = candidate.payment as { provider?: string; reference?: string; status?: string } | undefined;
    if (payment?.status === "paid") {
      skipped += 1;
      continue;
    }

    if (payment?.reference) {
      const providerResult = await checkPaymentProvider(candidate as Record<string, unknown>);
      if (providerResult.status === "paid") {
        try {
          // Paystack confirmed the exact reference, amount and currency. Reuse the
          // shared idempotent payment/ledger routine rather than expiring the order.
          await markOrderPaid(
            db,
            candidate._id,
            providerResult.provider,
            payment.reference,
            providerResult.transactionId,
            providerResult.amount,
            providerResult.currency
          );
        } catch {
          // Keep the order and inventory reserved if payment application or ledger
          // reconciliation fails; surface it for manual follow-up.
          await db.collection("payment_reconciliation").updateOne(
            { reference: payment.reference, provider: providerResult.provider },
            {
              $setOnInsert: {
                reference: payment.reference,
                provider: providerResult.provider,
                orderId: candidate._id,
                reason: "cron_verified_payment_could_not_be_applied",
                status: "manual_review",
                detectedAt: new Date()
              }
            },
            { upsert: true }
          );
          skipped += 1;
        }
        continue;
      }
      if (providerResult.status !== "terminal_failure") {
        // Never release inventory while a referenced payment may have succeeded.
        // Record a one-time review marker so unsupported providers and inconclusive
        // provider responses are visible to reconciliation instead of silently skipped.
        const reviewReason = ["paystack", "flutterwave"].includes(String(payment.provider))
          ? "payment_status_unverified"
          : "unsupported_payment_provider";
        await db.collection("orders").updateOne(
          {
            _id: candidate._id,
            status: "pending_payment",
            "payment.status": { $ne: "paid" },
            "payment.reference": payment.reference
          },
          {
            $set: {
              "payment.expiryReviewRequired": true,
              "payment.expiryReviewReason": reviewReason,
              // Retry provider verification after a cooldown instead of leaving
              // an inconclusive payment permanently excluded from reconciliation.
              "payment.expiryReviewRetryAfter": new Date(Date.now() + 6 * 60 * 60 * 1000),
              updatedAt: new Date()
            },
            $min: { "payment.expiryReviewRequiredAt": new Date() },
            $inc: { "payment.expiryReviewAttempts": 1 }
          }
        );
        skipped += 1;
        continue;
      }
    }

    const session = (await getMongoClient()).startSession();
    let expiredInCommittedTransaction = false;
    try {
      await session.withTransaction(async () => {
        // MongoDB may retry this callback; reset the flag on every attempt.
        expiredInCommittedTransaction = false;
        const filter: Record<string, unknown> = {
          _id: candidate._id,
          status: "pending_payment",
          createdAt: { $lte: cutoff },
          inventoryRestored: { $ne: true },
          "payment.status": { $ne: "paid" }
        };
        if (payment?.reference) {
          filter["payment.reference"] = payment.reference;
          filter["payment.provider"] = payment.provider;
        } else {
          filter.$or = [
            { "payment.reference": { $exists: false } },
            { "payment.reference": null },
            { "payment.reference": "" }
          ];
        }

        const current = await db.collection("orders").findOne(filter, { session });
        if (!current || current.payment?.status === "paid") return;
        await restoreOrderInventory(db, current._id, session);
        const result = await db.collection("orders").updateOne(
          { ...filter, inventoryRestored: true },
          {
            $set: {
              status: "cancelled",
              "payment.status": "void",
              cancellationReason: "unpaid_order_expired",
              expiredAt: new Date(),
              updatedAt: new Date()
            }
          },
          { session }
        );
        if (result.modifiedCount !== 1) throw new Error("ORDER_EXPIRY_CONFLICT");
        expiredInCommittedTransaction = true;
      });
      // Count only after withTransaction resolves successfully, never inside a retryable callback.
      if (expiredInCommittedTransaction) expired += 1;
      if (expiredInCommittedTransaction) {
        await createOrderNotification(db, {
          recipientId: candidate.buyerId,
          orderId: candidate._id.toString(),
          event: "order_expired_unpaid",
          title: "Your unpaid order expired",
          message: `Order ${candidate._id.toString()} expired because payment was not confirmed within the allowed time. The reserved inventory has been restored.`,
          metadata: { status: "cancelled", reason: "unpaid_order_expired" }
        });
      }
    } catch {
      // A transaction conflict is safe: a later run will re-check the current order.
      skipped += 1;
    } finally {
      await session.endSession();
    }
  }

  return NextResponse.json({ ok: true, scanned: candidates.length, expired, skipped, cutoff: cutoff.toISOString() }, {
    headers: { "Cache-Control": "no-store" }
  });
}
