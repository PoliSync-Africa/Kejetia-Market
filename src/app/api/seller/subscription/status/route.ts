import { NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth";
import { getDatabase } from "@/lib/mongodb";
import { VENDOR_SUBSCRIPTION_PRICING, isAwaitingFirstListing, quoteVendorSubscription, resolveIntroductoryOffer } from "@/lib/vendor-subscription-pricing.mjs";

export const dynamic = "force-dynamic";
const NO_STORE = { "Cache-Control": "no-store" };

export async function GET() {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "Authentication required." }, { status: 401, headers: NO_STORE });
  if (user.role === "staff" || user.sellerStatus !== "approved") return NextResponse.json({ error: "Selling access is required to view subscription details." }, { status: 403, headers: NO_STORE });
  const db = await getDatabase();
  const profile = await db.collection("seller_profiles").findOne({ status: "approved", $or: [{ $or: [{ userId: user._id }, { userId: user._id.toString() }] }, { userId: user._id.toString() }] }, {
    projection: { vendorSubscription: 1 }
  });
  if (!profile) return NextResponse.json({ error: "Approved vendor profile not found." }, { status: 404, headers: NO_STORE });
  const subscription = profile.vendorSubscription || {};
  const now = new Date();
  const rawEnd = subscription.currentPeriodEndAt;
  const parsedEnd = rawEnd instanceof Date ? rawEnd : typeof rawEnd === "string" ? new Date(rawEnd) : null;
  const end = parsedEnd && Number.isFinite(parsedEnd.getTime()) ? parsedEnd : null;
  const isWithinPeriod = Boolean(end && end > now);
  const awaitingFirstListing = isAwaitingFirstListing(subscription);
  const status = awaitingFirstListing ? "awaiting_first_listing"
    : isWithinPeriod && subscription.status === "trial" ? "trial"
    : isWithinPeriod && subscription.status === "active" ? "active"
    : "expired";
  // The same server rules that price the checkout produce what the vendor is shown.
  const monthlyQuote = quoteVendorSubscription(subscription, "monthly", now);
  const offer = resolveIntroductoryOffer(subscription, now);
  return NextResponse.json({
    status,
    currency: "GHS",
    monthlyPriceGhs: monthlyQuote.amountGhs,
    monthlyPricingTier: monthlyQuote.tier,
    standardMonthlyPriceGhs: VENDOR_SUBSCRIPTION_PRICING.standardMonthlyPriceGhs,
    introductoryMonthlyPriceGhs: VENDOR_SUBSCRIPTION_PRICING.introductoryMonthlyPriceGhs,
    yearlyPriceGhs: VENDOR_SUBSCRIPTION_PRICING.annualPriceGhs,
    introductory: {
      eligible: offer.eligible,
      monthsPaid: offer.monthsPaid,
      monthsRemaining: offer.monthsRemaining,
      totalMonths: VENDOR_SUBSCRIPTION_PRICING.introductoryMonths
    },
    plan: subscription.plan === "yearly" ? "yearly" : subscription.plan === "monthly" ? "monthly" : null,
    transitionPeriod: subscription.transitionPeriod === true,
    renewalReminderDays: 7,
    trialStartedAt: subscription.trialStartedAt || null,
    trialEndsAt: subscription.trialEndsAt || null,
    currentPeriodEndAt: end,
    daysRemaining: end && end > now ? Math.ceil((end.getTime() - now.getTime()) / 86400000) : 0,
    canRenew: !awaitingFirstListing
  }, { headers: NO_STORE });
}
