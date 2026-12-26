import { NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth";
import { getDatabase, getMongoClient } from "@/lib/mongodb";
import { getPaystackApiUrl } from "@/lib/paystack-api-url.mjs";
import { readJsonObjectLimited } from "@/lib/limited-json";
import { applyVerifiedVendorPayment, expectedPaymentAmountSubunit } from "@/lib/vendor-subscription-pricing.mjs";
import { createVendorBillingNotification } from "@/lib/vendor-billing-notifications";
import { storePendingVendorCardAuthorization } from "@/lib/vendor-card-auto-renewal.mjs";

export const dynamic = "force-dynamic";
const NO_STORE = { "Cache-Control": "no-store" };

export async function POST(request: Request) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "Sign in to verify your subscription payment." }, { status: 401, headers: NO_STORE });
  if (user.role === "staff" || user.sellerStatus !== "approved") return NextResponse.json({ error: "Selling access is required to verify subscription payments." }, { status: 403, headers: NO_STORE });
  const parsed = await readJsonObjectLimited(request, 8 * 1024);
  if (parsed.kind !== "ok") return NextResponse.json({ error: "Invalid payment verification request." }, { status: parsed.kind === "too_large" ? 413 : 400, headers: NO_STORE });
  const reference = typeof parsed.value.reference === "string" ? parsed.value.reference.trim() : "";
  if (!/^vendor-sub-[a-f0-9]{24}-[a-f0-9]+$/i.test(reference)) return NextResponse.json({ error: "A valid vendor subscription reference is required." }, { status: 400, headers: NO_STORE });
  const db = await getDatabase();
  const payments = db.collection("vendor_subscription_payments");
  const payment = await payments.findOne({ reference, userId: user._id, provider: "paystack" });
  if (!payment) return NextResponse.json({ error: "This payment reference does not belong to your Vendor Account." }, { status: 404, headers: NO_STORE });
  if (payment.status === "paid") {
    const profile = await db.collection("seller_profiles").findOne({ status: "approved", $or: [{ $or: [{ userId: user._id }, { userId: user._id.toString() }] }, { userId: user._id.toString() }] }, { projection: { "vendorSubscription.currentPeriodEndAt": 1 } });
    await createVendorBillingNotification(db, { userId: user._id, reference, amountGhs: Number(payment.amountSubunit) / 100, plan: payment.plan === "yearly" ? "yearly" : "monthly", periodEndAt: profile?.vendorSubscription?.currentPeriodEndAt });
    return NextResponse.json({ paid: true, message: "Subscription payment is already verified." }, { headers: NO_STORE });
  }
  const secret = process.env.PAYSTACK_SECRET_KEY;
  if (!secret) return NextResponse.json({ error: "Paystack verification is not configured." }, { status: 503, headers: NO_STORE });
  let response: Response;
  let payload: { status?: boolean; data?: { status?: string; reference?: string; amount?: number | string; currency?: string; id?: number | string; authorization?: { authorization_code?: string; reusable?: boolean; channel?: string; last4?: string; exp_month?: string | number; exp_year?: string | number } } } | null;
  try {
    response = await fetch(getPaystackApiUrl(`/transaction/verify/${encodeURIComponent(reference)}`), {
      headers: { Authorization: `Bearer ${secret}` }, cache: "no-store", signal: AbortSignal.timeout(10000)
    });
    payload = await response.json().catch(() => null);
  } catch {
    return NextResponse.json({ error: "Paystack verification is temporarily unavailable. No subscription state was changed." }, { status: 502, headers: NO_STORE });
  }
  const data = payload?.data;
  // Never reconcile a local payment from a response for a different reference.
  if (!response.ok || payload?.status !== true || !data?.status || String(data.reference || "") !== reference) {
    return NextResponse.json({ paid: false, status: "unverified", message: "Paystack has not returned a conclusive result for this payment reference." }, { status: 409, headers: NO_STORE });
  }
  const providerStatus = String(data.status).toLowerCase();
  if (providerStatus !== "success") {
    // Only provider-confirmed terminal outcomes release the checkout guard.
    // "pending", "ongoing", and unknown statuses remain unresolved to prevent
    // a second charge while the original transaction could still settle.
    const terminalProviderStatuses = new Set(["failed", "abandoned"]);
    if (terminalProviderStatuses.has(providerStatus)) {
      await payments.updateOne(
        { _id: payment._id, status: { $in: ["pending", "initializing", "initialization_unknown"] } },
        { $set: { status: providerStatus, providerStatus, providerTerminalAt: new Date(), updatedAt: new Date() } }
      );
      // A concurrent webhook/verification may have won the state transition.
      // Re-read before telling the seller this payment is safe to replace.
      const latestPayment = await payments.findOne({ _id: payment._id }, { projection: { status: 1 } });
      if (latestPayment?.status === "paid") {
        return NextResponse.json({ paid: true, message: "Subscription payment is already verified." }, { headers: NO_STORE });
      }
      if (latestPayment?.status !== providerStatus) {
        return NextResponse.json({
          paid: false,
          status: latestPayment?.status || "unverified",
          message: "The payment state changed during reconciliation. Refresh and verify again before starting another checkout."
        }, { status: 409, headers: NO_STORE });
      }
      return NextResponse.json({
        paid: false,
        status: providerStatus,
        terminal: true,
        message: "Paystack confirmed this checkout did not complete. You can safely start a new subscription checkout."
      }, { status: 409, headers: NO_STORE });
    }
    return NextResponse.json({
      paid: false,
      status: providerStatus || "unverified",
      message: "Paystack has not confirmed a successful or terminal payment outcome. This checkout remains unresolved."
    }, { status: 409, headers: NO_STORE });
  }
  const plan = payment.plan === "yearly" ? "yearly" : "monthly";
  const expectedAmountSubunit = expectedPaymentAmountSubunit(payment);
  const expectedAmountGhs = expectedAmountSubunit / 100;
  if (String(data.reference || "") !== reference || Number(data.amount) !== expectedAmountSubunit ||
      Number(payment.amountSubunit) !== expectedAmountSubunit ||
      String(data.currency || "").toUpperCase() !== "GHS") {
    await payments.updateOne({ _id: payment._id, status: { $ne: "paid" } }, {
      $set: { status: "manual_review", mismatchDetectedAt: new Date(), verifiedAmountSubunit: data.amount ?? null, verifiedCurrency: data.currency ?? null, verifiedReference: data.reference ?? null, updatedAt: new Date() }
    });
    return NextResponse.json({ error: "The verified transaction does not match the expected subscription plan amount. It has been flagged for manual review; no subscription was activated." }, { status: 409, headers: NO_STORE });
  }
  const client = await getMongoClient();
  const session = client.startSession();
  const now = new Date();
  let result: { paid: boolean; periodEndAt?: Date } = { paid: false };
  try {
    await session.withTransaction(async () => {
      const current = await payments.findOne({ _id: payment._id }, { session });
      if (!current) throw new Error("SUBSCRIPTION_PAYMENT_NOT_FOUND");
      if (current.status === "paid") { result = { paid: true }; return; }
      if (!["pending", "initializing", "initialization_unknown"].includes(String(current.status))) throw new Error("SUBSCRIPTION_PAYMENT_NOT_PAYABLE");
      const profiles = db.collection("seller_profiles");
      const profile = await profiles.findOne({ status: "approved", $or: [{ $or: [{ userId: user._id }, { userId: user._id.toString() }] }, { userId: user._id.toString() }] }, { session, projection: { vendorSubscription: 1 } });
      if (!profile) throw new Error("APPROVED_VENDOR_PROFILE_NOT_FOUND");
      const applied = applyVerifiedVendorPayment(profile.vendorSubscription, { plan, pricingTier: current.pricingTier, reference }, now);
      if (!applied.ok) throw new Error("INTRODUCTORY_ENTITLEMENT_UNAVAILABLE");
      const { periodStartAt, periodEndAt } = applied;
      const paymentUpdate = await payments.updateOne({ _id: payment._id, status: current.status }, {
        $set: { status: "paid", paidAt: now, providerTransactionId: String(data.id || ""), verifiedAmountSubunit: expectedAmountSubunit, verifiedCurrency: "GHS", updatedAt: now }
      }, { session });
      if (paymentUpdate.modifiedCount !== 1) throw new Error("SUBSCRIPTION_PAYMENT_CONFLICT");
      const profileUpdate = await profiles.updateOne({ status: "approved", $or: [{ $or: [{ userId: user._id }, { userId: user._id.toString() }] }, { userId: user._id.toString() }] }, {
        $set: applied.set,
        $unset: { "vendorSubscription.transitionPeriod": "", "vendorSubscription.transitionStartedAt": "", "vendorSubscription.transitionIssuedBy": "" }
      }, { session });
      if (profileUpdate.matchedCount !== 1) throw new Error("VENDOR_SUBSCRIPTION_UPDATE_CONFLICT");
      // Re-enable only listings this expiry job deactivated. Seller/admin
      // disabled listings have no subscriptionDeactivatedAt marker and stay off.
      await db.collection("products").updateMany(
        { sellerId: String(user._id), status: "inactive", subscriptionDeactivatedAt: { $exists: true } },
        { $set: { status: "active", updatedAt: now }, $unset: { subscriptionDeactivatedAt: "" } },
        { session }
      );
      await db.collection("admin_audit_log").insertOne({
        action: "vendor_subscription_payment_verified", actorId: user._id, actorRole: "vendor",
        targetType: "vendor_subscription", targetId: user._id, reference, amountGhs: expectedAmountGhs, plan, pricingTier: applied.tier,
        currency: "GHS", periodStartAt, periodEndAt, createdAt: now
      }, { session });
      result = { paid: true, periodEndAt };
    });
  } catch (error) {
    const code = error instanceof Error ? error.message : "";
    if (code === "INTRODUCTORY_ENTITLEMENT_UNAVAILABLE") {
      // The payment was quoted at the introductory price but that month's
      // entitlement is no longer available. Never activate; an administrator decides.
      await payments.updateOne({ _id: payment._id, status: { $ne: "paid" } }, {
        $set: { status: "manual_review", mismatchDetectedAt: new Date(), mismatchReason: "introductory_entitlement_unavailable", verifiedAmountSubunit: expectedAmountSubunit, verifiedCurrency: "GHS", updatedAt: new Date() }
      });
      return NextResponse.json({ error: "This payment was made at the introductory price, but that introductory month is no longer available. It has been flagged for manual review; no subscription was activated." }, { status: 409, headers: NO_STORE });
    }
    if (code === "SUBSCRIPTION_PAYMENT_NOT_PAYABLE") return NextResponse.json({ error: "This payment is not in a verifiable state." }, { status: 409, headers: NO_STORE });
    return NextResponse.json({ error: "Payment was verified by Paystack but the subscription update could not be completed safely. Retry verification or contact support." }, { status: 503, headers: NO_STORE });
  } finally {
    await session.endSession();
  }
  if (result.paid) {
    const latestPayment = await payments.findOne({ _id: payment._id });
    try {
      await storePendingVendorCardAuthorization({ db, userId: user._id, payment: latestPayment, authorization: data.authorization, now: new Date() });
    } catch (error) {
      console.error("Could not securely stage vendor card auto-renewal authorization:", error instanceof Error ? error.message : "unknown error");
    }
    await createVendorBillingNotification(db, { userId: user._id, reference, amountGhs: expectedAmountGhs, plan, periodEndAt: result.periodEndAt });
  }
  return NextResponse.json({ paid: result.paid, periodEndAt: result.periodEndAt || null, message: "Paystack payment verified successfully." }, { headers: NO_STORE });
}
