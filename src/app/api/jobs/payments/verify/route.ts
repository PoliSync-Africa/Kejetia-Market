import { NextResponse } from "next/server";
import { ObjectId } from "mongodb";
import { getCurrentUser } from "@/lib/auth";
import { getDatabase } from "@/lib/mongodb";
import { getPaystackApiUrl } from "@/lib/paystack-api-url.mjs";
import { readJsonObjectLimited } from "@/lib/limited-json";
import { activateVerifiedJobsCareersPayment } from "@/lib/jobs-careers-payments";

export const dynamic = "force-dynamic";
const NO_STORE = { "Cache-Control": "no-store, private" };

type VerifiedPayload = {
  status?: boolean;
  message?: string;
  data?: {
    status?: string;
    reference?: string;
    amount?: number | string;
    currency?: string;
    customer?: { email?: string };
    paid_at?: string;
    channel?: string;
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
  if (payment.status === "verified") return NextResponse.json({ ok: true, verified: true, alreadyApplied: true, type: payment.type }, { headers: NO_STORE });
  if (!["pending", "initializing", "initialization_unknown"].includes(String(payment.status))) {
    return NextResponse.json({ error: "This payment is not in a verifiable state. Contact support if you were charged." }, { status: 409, headers: NO_STORE });
  }

  let response: Response;
  let provider: VerifiedPayload | null;
  try {
    response = await fetch(getPaystackApiUrl("/transaction/verify/" + encodeURIComponent(reference)), {
      headers: { Authorization: `Bearer ${secret}` },
      cache: "no-store",
      signal: AbortSignal.timeout(10000)
    });
    provider = await response.json().catch(() => null);
  } catch {
    return NextResponse.json({ error: "Paystack could not be reached. No listing was activated; try verification again." }, { status: 502, headers: NO_STORE });
  }
  const transaction = provider?.data;
  const amount = Number(transaction?.amount);
  if (!response.ok || provider?.status !== true || transaction?.status !== "success" ||
      transaction.reference !== reference || amount !== Number(payment.amountSubunit) ||
      String(transaction.currency || "").toUpperCase() !== "GHS" ||
      String(transaction.customer?.email || "").trim().toLowerCase() !== String(user.email || "").trim().toLowerCase()) {
    if (transaction?.status && transaction.status !== "success") {
      await payments.updateOne({ _id: payment._id, userId: user._id, status: { $in: ["pending", "initializing", "initialization_unknown"] } }, {
        $set: { providerStatus: String(transaction.status).slice(0, 40), lastVerifiedAt: new Date(), updatedAt: new Date() }
      });
    }
    return NextResponse.json({ error: "Paystack has not verified a successful payment matching this reference, amount, currency and account. Nothing was activated." }, { status: 409, headers: NO_STORE });
  }

  try {
    const activation = await activateVerifiedJobsCareersPayment(db, payment as Record<string, any>, transaction || {});
    return NextResponse.json({
      ok: true,
      verified: true,
      activated: !activation.alreadyApplied,
      alreadyApplied: activation.alreadyApplied,
      type: activation.type,
      expiresAt: activation.expiresAt.toISOString()
    }, { headers: NO_STORE });
  } catch (error) {
    const code = error instanceof Error ? error.message : "";
    if (code === "JOBS_DRAFTS_CHANGED" || code === "JOBS_VACANCY_INCOMPLETE" || code === "JOBS_APPLICATION_METHOD_MISSING" || code === "JOBS_VACANCY_DEADLINE_PASSED" || code === "JOBS_SALARY_RANGE_INVALID" || code === "JOBS_SALARY_EXACT_INVALID" || code === "JOBS_PUBLIC_CONTACT_INVALID" || code === "JOBS_VACANCY_DEADLINE_RENEWAL_UNSUPPORTED") {
      return NextResponse.json({ error: "Payment was verified, but the saved draft could not be activated. Contact support with reference " + reference + "; do not pay again.", paymentVerified: true, reference }, { status: 409, headers: NO_STORE });
    }
    if (code === "JOBS_PAYMENT_STATE_CHANGED") {
      const current = await payments.findOne({ reference, userId: user._id });
      if (current?.status === "verified") return NextResponse.json({ ok: true, verified: true, alreadyApplied: true, type: current.type }, { headers: NO_STORE });
    }
    throw error;
  }
}
