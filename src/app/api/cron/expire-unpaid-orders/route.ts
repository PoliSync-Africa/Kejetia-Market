import { timingSafeEqual } from "node:crypto";
import { NextResponse } from "next/server";
import { getMongoClient } from "@/lib/mongodb";
import { amountToSubunit } from "@/lib/payments";
import { restoreOrderInventory } from "@/lib/marketplace";

export const dynamic = "force-dynamic";
export const maxDuration = 120;

type PaymentLookup = "paid" | "terminal_failure" | "unknown";

function authorized(request: Request) {
  const secret = process.env.CRON_SECRET?.trim();
  const supplied = request.headers.get("authorization") || "";
  if (!secret || !supplied.startsWith("Bearer ")) return false;
  const token = supplied.slice(7).trim();
  const expectedBuffer = Buffer.from(secret);
  const suppliedBuffer = Buffer.from(token);
  return expectedBuffer.length === suppliedBuffer.length && timingSafeEqual(expectedBuffer, suppliedBuffer);
}

async function checkPaymentProvider(order: Record<string, unknown>): Promise<PaymentLookup> {
  const payment = order.payment as { provider?: string; reference?: string; status?: string } | undefined;
  const reference = payment?.reference;
  const provider = payment?.provider;
  if (!reference || typeof reference !== "string") return "unknown";

  try {
    let response: Response;
    let payload: {
      status?: boolean | string;
      message?: string;
      data?: { status?: string; reference?: string; tx_ref?: string; amount?: number | string; currency?: string };
    } | null;

    if (provider === "paystack") {
      const secret = process.env.PAYSTACK_SECRET_KEY;
      if (!secret) return "unknown";
      response = await fetch(`https://api.paystack.co/transaction/verify/${encodeURIComponent(reference)}`, {
        headers: { Authorization: `Bearer ${secret}` },
        cache: "no-store",
        signal: AbortSignal.timeout(10000)
      });
      payload = await response.json().catch(() => null);
      const data = payload?.data;
      if ((!response.ok || payload?.status !== true || !data) &&
          (response.status === 404 || /transaction reference not found|no transaction found/i.test(payload?.message || ""))) return "terminal_failure";
      if (!response.ok || payload?.status !== true || !data ||
          data.reference !== reference ||
          Number(data.amount) !== amountToSubunit(Number(order.total)) ||
          String(data.currency).toUpperCase() !== String(order.currency || "GHS").toUpperCase()) return "unknown";
      if (data.status === "success") return "paid";
      return ["failed", "abandoned", "cancelled", "expired"].includes(data.status || "") ? "terminal_failure" : "unknown";
    }

    if (provider === "flutterwave") {
      const secret = process.env.FLW_SECRET_KEY || process.env.FLUTTERWAVE_SECRET_KEY;
      if (!secret) return "unknown";
      const url = new URL("https://api.flutterwave.com/v3/transactions/verify_by_reference");
      url.searchParams.set("tx_ref", reference);
      response = await fetch(url, {
        headers: { Authorization: `Bearer ${secret}` },
        cache: "no-store",
        signal: AbortSignal.timeout(10000)
      });
      payload = await response.json().catch(() => null);
      const data = payload?.data;
      if ((!response.ok || payload?.status !== "success" || !data) &&
          (response.status === 404 || /no transaction (was )?found|transaction not found/i.test(payload?.message || ""))) return "terminal_failure";
      if (!response.ok || payload?.status !== "success" || !data ||
          data.tx_ref !== reference ||
          Math.round(Number(data.amount) * 100) !== Math.round(Number(order.total) * 100) ||
          String(data.currency).toUpperCase() !== String(order.currency || "GHS").toUpperCase()) return "unknown";
      if (data.status === "successful") return "paid";
      return ["failed", "cancelled", "expired", "abandoned"].includes(data.status || "") ? "terminal_failure" : "unknown";
    }
  } catch {
    // If a provider cannot be reached, preserve stock and retry on the next scheduled run.
    return "unknown";
  }
  return "unknown";
}

export async function POST(request: Request) {
  if (!process.env.CRON_SECRET) {
    return NextResponse.json({ error: "Scheduled expiry is not configured." }, { status: 503 });
  }
  if (!authorized(request)) return NextResponse.json({ error: "Unauthorized." }, { status: 401 });

  const expiryHours = Math.max(24, Number.parseInt(process.env.UNPAID_ORDER_EXPIRY_HOURS || "24", 10) || 24);
  const cutoff = new Date(Date.now() - expiryHours * 60 * 60 * 1000);
  const db = (await getMongoClient()).db(process.env.MONGODB_DB || "kejetia_market");
  const candidates = await db.collection("orders")
    .find({
      status: "pending_payment",
      createdAt: { $lte: cutoff },
      inventoryRestored: { $ne: true },
      "payment.status": { $ne: "paid" }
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
      const providerStatus = await checkPaymentProvider(candidate as Record<string, unknown>);
      if (providerStatus !== "terminal_failure") {
        // Successful, pending, mismatched, or unverifiable payments are never expired here.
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
