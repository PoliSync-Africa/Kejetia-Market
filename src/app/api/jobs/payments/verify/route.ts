import { NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth";
import { getDatabase, getMongoClient } from "@/lib/mongodb";
import { getPaystackApiUrl } from "@/lib/paystack-api-url.mjs";
import { readJsonObjectLimited } from "@/lib/limited-json";
import { activateVerifiedJobsPayment } from "@/lib/jobs-careers-activation.mjs";

export const dynamic = "force-dynamic";
const NO_STORE = { "Cache-Control": "no-store, private" };

type VerifiedPayload = {
  status?: boolean;
  message?: string;
  data?: {
    id?: string | number;
    status?: string;
    reference?: string;
    amount?: number | string;
    currency?: string;
    customer?: { email?: string };
    paid_at?: string;
    channel?: string;
    authorization?: { authorization_code?: string; reusable?: boolean };
  };
};

export async function POST(request: Request) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "Sign in to verify Jobs & Careers payment." }, { status: 401, headers: NO_STORE });
  const parsed = await readJsonObjectLimited(request, 4 * 1024);
  if (parsed.kind !== "ok") return NextResponse.json({ error: "Provide the payment reference returned by checkout." }, { status: parsed.kind === "too_large" ? 413 : 400, headers: NO_STORE });
  const reference = typeof parsed.value.reference === "string" ? parsed.value.reference.trim() : "";
  if (!/^jobs-(seeker|hirer)-[a-f0-9]{24}-[a-f0-9]{10}$/i.test(reference)) {
    return NextResponse.json({ error: "Invalid Jobs & Careers payment reference." }, { status: 400, headers: NO_STORE });
  }
  const secret = process.env.PAYSTACK_SECRET_KEY;
  if (!secret) return NextResponse.json({ error: "Payment verification is not configured." }, { status: 503, headers: NO_STORE });
  const db = await getDatabase();
  const payments = db.collection("job_careers_payments");
  const payment = await payments.findOne({ reference, userId: user._id });
  if (!payment) return NextResponse.json({ error: "Payment reference not found for this account." }, { status: 404, headers: NO_STORE });
  if (payment.status === "verified") return NextResponse.json({ ok: true, verified: true, alreadyApplied: true, type: payment.type, expiresAt: payment.expiresAt ?? null }, { headers: NO_STORE });
  if (!["pending", "initializing", "initialization_unknown"].includes(String(payment.status))) {
    return NextResponse.json({ error: "This payment needs support review before another payment can be started. Keep reference " + reference + ".", reference }, { status: 409, headers: NO_STORE });
  }

  let response: Response;
  let provider: VerifiedPayload | null;
  try {
    response = await fetch(getPaystackApiUrl("/transaction/verify/" + encodeURIComponent(reference)), {
      headers: { Authorization: `Bearer ${secret}` }, cache: "no-store", signal: AbortSignal.timeout(10000)
    });
    provider = await response.json().catch(() => null);
  } catch {
    return NextResponse.json({ error: "Paystack could not be reached. No listing was activated; try verification again." }, { status: 502, headers: NO_STORE });
  }
  const transaction = provider?.data;
  if (!response.ok || provider?.status !== true || transaction?.status !== "success") {
    if (transaction?.status && ["failed", "abandoned"].includes(String(transaction.status).toLowerCase()) && transaction.reference === reference) {
      await payments.updateOne({ _id: payment._id, status: { $in: ["pending", "initializing", "initialization_unknown"] } }, {
        $set: { status: "failed", providerStatus: String(transaction.status).slice(0, 40), lastVerifiedAt: new Date(), updatedAt: new Date() }
      });
    }
    return NextResponse.json({ error: "Paystack has not verified a successful payment. Nothing was activated." }, { status: 409, headers: NO_STORE });
  }

  const amountMatches = transaction.reference === reference &&
    Number(transaction.amount) === Number(payment.amountSubunit) &&
    String(transaction.currency || "").toUpperCase() === "GHS" &&
    String(transaction.customer?.email || "").trim().toLowerCase() === String(payment.customerEmail || "").trim().toLowerCase();
  if (!amountMatches) {
    await payments.updateOne({ _id: payment._id, status: { $in: ["pending", "initializing", "initialization_unknown"] } }, {
      $set: { status: "manual_review", providerStatus: "success_details_mismatch", lastVerifiedAt: new Date(), updatedAt: new Date() }
    });
    await db.collection("payment_reconciliation").updateOne(
      { reference, provider: "paystack" },
      { $setOnInsert: { reference, provider: "paystack", reason: "jobs_careers_verified_payment_details_mismatch", status: "manual_review", detectedAt: new Date(), userId: user._id } },
      { upsert: true }
    );
    return NextResponse.json({ error: "Paystack reports a successful transaction but its details do not match this listing. It has been flagged for manual review; do not pay again.", paymentVerified: true, reference }, { status: 409, headers: NO_STORE });
  }

  try {
    const client = await getMongoClient();
    const result = await activateVerifiedJobsPayment({ db, client, payment, transaction });
    return NextResponse.json({
      ok: true, verified: true, activated: result.activated,
      alreadyApplied: result.alreadyApplied, type: result.type,
      autoRenewRequested: result.autoRenewRequested, autoRenewEnabled: result.autoRenewEnabled,
      expiresAt: result.expiresAt instanceof Date ? result.expiresAt.toISOString() : null
    }, { headers: NO_STORE });
  } catch (error) {
    const code = error instanceof Error ? error.message : "";
    if (code === "JOBS_PAYMENT_STATE_CHANGED") {
      const current = await payments.findOne({ _id: payment._id, userId: user._id });
      if (current?.status === "verified") return NextResponse.json({ ok: true, verified: true, alreadyApplied: true, type: current.type, autoRenewRequested: current.autoRenewRequested === true, autoRenewEnabled: current.autoRenewEnabled === true, expiresAt: current.expiresAt ?? null }, { headers: NO_STORE });
    }
    if (["JOBS_DRAFTS_CHANGED", "JOBS_PROFILE_INCOMPLETE", "JOBS_VACANCY_INCOMPLETE", "JOBS_PAYMENT_VERIFICATION_MISMATCH"].includes(code)) {
      await payments.updateOne({ _id: payment._id, status: { $in: ["pending", "initializing", "initialization_unknown"] } }, {
        $set: { status: "manual_review", providerStatus: "success_activation_blocked", lastVerifiedAt: new Date(), updatedAt: new Date() }
      });
      await db.collection("payment_reconciliation").updateOne(
        { reference, provider: "paystack" },
        { $setOnInsert: { reference, provider: "paystack", reason: "jobs_careers_payment_verified_but_activation_blocked", status: "manual_review", detectedAt: new Date(), userId: user._id } },
        { upsert: true }
      );
      return NextResponse.json({ error: "Paystack verified the payment, but the saved listing could not be safely activated. It has been flagged for manual review; do not pay again. Reference: " + reference, paymentVerified: true, reference }, { status: 409, headers: NO_STORE });
    }
    throw error;
  }
}
