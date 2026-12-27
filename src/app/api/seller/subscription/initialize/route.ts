import { NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth";
import { getDatabase } from "@/lib/mongodb";
import { makeReference } from "@/lib/payments";
import { readJsonObjectLimited } from "@/lib/limited-json";
import { getPaystackApiUrl } from "@/lib/paystack-api-url.mjs";
import { isAwaitingFirstListing, quoteVendorSubscription } from "@/lib/vendor-subscription-pricing.mjs";

export const dynamic = "force-dynamic";
const NO_STORE = { "Cache-Control": "no-store" };

export async function POST(request: Request) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "Sign in to manage your vendor subscription." }, { status: 401, headers: NO_STORE });
  if (user.role === "staff" || user.sellerStatus !== "approved") return NextResponse.json({ error: "Selling access is required to subscribe." }, { status: 403, headers: NO_STORE });
  if (!user.email) return NextResponse.json({ error: "A verified account email is required for subscription payment." }, { status: 400, headers: NO_STORE });
  const secret = process.env.PAYSTACK_SECRET_KEY;
  if (!secret) return NextResponse.json({ error: "Paystack checkout is not configured." }, { status: 503, headers: NO_STORE });

  const parsed = await readJsonObjectLimited(request, 8 * 1024);
  if (parsed.kind !== "ok") return NextResponse.json({ error: "Invalid subscription plan request." }, { status: parsed.kind === "too_large" ? 413 : 400, headers: NO_STORE });
  const plan = parsed.value.plan === "yearly" ? "yearly" : parsed.value.plan === "business" ? "business" : parsed.value.plan === "monthly" || parsed.value.plan == null ? "monthly" : null;
  const autoRenewConsent = parsed.value.autoRenewConsent === true;
  if (!plan) return NextResponse.json({ error: "Choose an introductory, business or yearly subscription plan." }, { status: 400, headers: NO_STORE });

  const db = await getDatabase();
  const profiles = db.collection("seller_profiles");
  const profile = await profiles.findOne({ status: "approved", $or: [{ userId: user._id }, { userId: user._id.toString() }] }, { projection: { vendorSubscription: 1 } });
  if (!profile) return NextResponse.json({ error: "An approved vendor profile is required." }, { status: 403, headers: NO_STORE });
  const now = new Date();
  if (isAwaitingFirstListing(profile.vendorSubscription)) {
    return NextResponse.json({ error: "Your 30-day free trial starts when your first listing is approved. No subscription payment is due yet." }, { status: 409, headers: NO_STORE });
  }
  // The server, not the browser, decides which price applies to this vendor.
  const quote = quoteVendorSubscription(profile.vendorSubscription, plan, now);
  const amountGhs = quote.amountGhs;
  const amountSubunit = amountGhs * 100;
  const payments = db.collection("vendor_subscription_payments");
  const pending = await payments.findOne({
    userId: user._id,
    $or: [
      // A pending provider checkout can still settle after 15 minutes. Keep it
      // unresolved until verification/reconciliation rather than risk a second charge.
      { status: { $in: ["initializing", "initialization_unknown", "pending"] } }
    ]
  }, { sort: { createdAt: -1 } });
  if (pending) {
    const pendingPlan = pending.plan === "yearly" ? "yearly" : pending.pricingTier === "standard" ? "business" : "monthly";
    // Do not expose a verification reference for a checkout that still has a
    // live provider URL. The seller can resume it by selecting its original plan.
    if (pendingPlan !== plan) return NextResponse.json({ error: "A checkout for the other subscription plan is already pending. Select its original plan to resume it, or verify/reconcile it before switching plans." }, { status: 409, headers: NO_STORE });
    if (typeof pending.checkoutUrl === "string" && /^https:\/\/checkout\.paystack\.com\//.test(pending.checkoutUrl) && Number(pending.amountSubunit) === amountSubunit) {
      return NextResponse.json({ reference: pending.reference, authorizationUrl: pending.checkoutUrl, resumed: true }, { headers: NO_STORE });
    }
    return NextResponse.json({ error: "An earlier subscription payment is still unresolved. Verify this payment below before starting another checkout.", reference: pending.reference }, { status: 409, headers: NO_STORE });
  }
  // Serialize the check-and-create sequence per seller. The unique _id
  // makes simultaneous requests contend on one lock document; the lease lets a
  // later request recover if a process dies while holding the lock.
  const locks = db.collection("vendor_subscription_checkout_locks");
  const lockUntil = new Date(now.getTime() + 60 * 1000);
  try {
    await locks.findOneAndUpdate(
      { _id: user._id, $or: [{ leaseUntil: { $lte: now } }, { leaseUntil: { $exists: false } }] },
      { $set: { leaseUntil: lockUntil, updatedAt: now } },
      { upsert: true, returnDocument: "after" }
    );
  } catch (error) {
    if (error && typeof error === "object" && "code" in error && error.code === 11000) {
      return NextResponse.json({ error: "A subscription checkout is already being started. Wait a moment and refresh before retrying." }, { status: 409, headers: NO_STORE });
    }
    throw error;
  }

  // Recheck while holding the lock: another request may have created a payment
  // after our first lookup but before this request acquired the lease.
  const pendingAfterLock = await payments.findOne({
    userId: user._id,
    $or: [
      { status: { $in: ["initializing", "initialization_unknown", "pending"] } }
    ]
  }, { sort: { createdAt: -1 } });
  if (pendingAfterLock) {
    await locks.deleteOne({ _id: user._id, leaseUntil: lockUntil });
    const pendingPlan = pendingAfterLock.plan === "yearly" ? "yearly" : pendingAfterLock.pricingTier === "standard" ? "business" : "monthly";
    if (pendingPlan !== plan) return NextResponse.json({ error: "A checkout for the other subscription plan is already pending. Select its original plan to resume it, or verify/reconcile it before switching plans." }, { status: 409, headers: NO_STORE });
    if (typeof pendingAfterLock.checkoutUrl === "string" && /^https:\/\/checkout\.paystack\.com\//.test(pendingAfterLock.checkoutUrl) && Number(pendingAfterLock.amountSubunit) === amountSubunit) {
      return NextResponse.json({ reference: pendingAfterLock.reference, authorizationUrl: pendingAfterLock.checkoutUrl, resumed: true }, { headers: NO_STORE });
    }
    return NextResponse.json({ error: "An earlier subscription payment is still unresolved. Verify this payment below before starting another checkout.", reference: pendingAfterLock.reference }, { status: 409, headers: NO_STORE });
  }

  const reference = makeReference("vendor-sub", user._id);
  try {
    await payments.insertOne({
      reference, userId: user._id, provider: "paystack", plan, pricingTier: quote.tier, introductorySlot: quote.introductorySlot, amountSubunit, amountGhs,
      autoRenewConsent, autoRenewConsentAt: autoRenewConsent ? now : null, autoRenewConsentVersion: autoRenewConsent ? "vendor-card-auto-renewal-v1" : null,
      currency: "GHS", status: "initializing", createdAt: now, updatedAt: now
    });
  } finally {
    await locks.deleteOne({ _id: user._id, leaseUntil: lockUntil });
  }
  const appUrl = process.env.NEXT_PUBLIC_APP_URL || process.env.APP_URL;
  let callbackUrl = "";
  try {
    if (!appUrl) throw new Error("APP_URL_MISSING");
    const base = new URL(appUrl);
    if (process.env.NODE_ENV === "production" && base.protocol !== "https:") throw new Error("APP_URL_MUST_USE_HTTPS");
    callbackUrl = new URL("/seller/subscription/callback", base).toString();
  } catch {
    await payments.updateOne({ reference, status: "initializing" }, { $set: { status: "initialization_failed", updatedAt: new Date() } });
    return NextResponse.json({ error: "Configure APP_URL as the canonical application origin before enabling subscription checkout." }, { status: 503, headers: NO_STORE });
  }
  let response: Response;
  let payload: { status?: boolean; message?: string; data?: { authorization_url?: string; access_code?: string; reference?: string } } | null;
  try {
    response = await fetch(getPaystackApiUrl("/transaction/initialize"), {
      method: "POST",
      headers: { Authorization: `Bearer ${secret}`, "Content-Type": "application/json" },
      body: JSON.stringify({
        email: user.email,
        amount: amountSubunit,
        currency: "GHS",
        reference,
        callback_url: callbackUrl,
        metadata: { purpose: "vendor_subscription", plan, pricingTier: quote.tier, vendorUserId: user._id.toString(), amountGhs }
      }),
      cache: "no-store",
      signal: AbortSignal.timeout(10000)
    });
    payload = await response.json().catch(() => null);
  } catch {
    await payments.updateOne({ reference, status: "initializing" }, { $set: { status: "initialization_unknown", updatedAt: new Date() } });
    return NextResponse.json({ error: "Paystack could not be reached. The payment reference was preserved; refresh before retrying." }, { status: 502, headers: NO_STORE });
  }
  const checkout = payload?.data?.authorization_url;
  if (!response.ok || payload?.status !== true || typeof checkout !== "string" || !checkout.startsWith("https://checkout.paystack.com/") || payload.data?.reference !== reference) {
    await payments.updateOne({ reference, status: "initializing" }, { $set: { status: "initialization_failed", providerMessage: String(payload?.message || "Paystack initialization failed").slice(0, 200), updatedAt: new Date() } });
    return NextResponse.json({ error: "Paystack did not return a valid checkout session. No subscription was activated." }, { status: 502, headers: NO_STORE });
  }
  await payments.updateOne({ reference, status: "initializing" }, {
    $set: { status: "pending", checkoutUrl: checkout, accessCode: payload.data?.access_code || null, initializedAt: new Date(), updatedAt: new Date() }
  });
  return NextResponse.json({ reference, authorizationUrl: checkout, amountGhs, pricingTier: quote.tier }, { headers: NO_STORE });
}
