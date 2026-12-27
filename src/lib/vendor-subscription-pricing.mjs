// Vendor subscription pricing and eligibility rules. The server decides the
// price of every checkout from these rules; the browser only displays them.
const DAY_MS = 24 * 60 * 60 * 1000;

export const VENDOR_SUBSCRIPTION_PRICING = Object.freeze({
  currency: "GHS",
  trialDays: 30,
  monthlyPeriodDays: 30,
  annualPeriodDays: 365,
  introductoryMonthlyPriceGhs: 40,
  introductoryMonths: 3,
  standardMonthlyPriceGhs: 85,
  annualPriceGhs: 960,
  // Checkouts opened before this price schedule keep the amount they quoted.
  legacyMonthlyPriceGhs: 100,
  legacyYearlyPriceGhs: 1050
});

function toDate(value) {
  const date = value instanceof Date ? value : typeof value === "string" ? new Date(value) : null;
  return date && Number.isFinite(date.getTime()) ? date : null;
}

/** The 30-day trial runs from the exact approval time of the first listing. */
export function vendorTrialWindow(startedAt) {
  return {
    trialStartedAt: startedAt,
    trialEndsAt: new Date(startedAt.getTime() + VENDOR_SUBSCRIPTION_PRICING.trialDays * DAY_MS)
  };
}

/** An approved vendor whose first listing has not been approved yet: no trial, nothing due. */
export function isAwaitingFirstListing(subscription) {
  return Boolean(subscription) && subscription.status === "pending_first_listing" &&
    !subscription.trialStartedAt && !subscription.currentPeriodEndAt;
}

/** A new paid period starts when the current one ends, or now if access has lapsed. */
export function resolveNextPeriodStart(subscription, now) {
  const existingEnd = toDate(subscription?.currentPeriodEndAt);
  return existingEnd && existingEnd > now ? existingEnd : now;
}

/**
 * Three consecutive 30-day introductory opportunities begin with the first
 * introductory payment. A month that passes unpaid is lost, not banked.
 * Every vendor gets the offer once, including vendors who paid earlier prices.
 */
export function resolveIntroductoryOffer(subscription, now) {
  const pricing = VENDOR_SUBSCRIPTION_PRICING;
  const sub = subscription || {};
  const monthsPaid = Number.isSafeInteger(sub.introductoryMonthsPaid) && sub.introductoryMonthsPaid > 0 ? sub.introductoryMonthsPaid : 0;
  const startedAt = toDate(sub.introductoryStartedAt);
  const none = (reason, slot) => ({ eligible: false, reason, slot, monthsPaid, monthsRemaining: 0 });
  const periodStart = resolveNextPeriodStart(sub, now);
  const slot = startedAt ? Math.floor((periodStart.getTime() - startedAt.getTime()) / (pricing.monthlyPeriodDays * DAY_MS)) : 0;
  if (monthsPaid >= pricing.introductoryMonths) return none("introductory_months_used", slot);
  if (slot < 0 || slot >= pricing.introductoryMonths) return none("introductory_window_ended", slot);
  return {
    eligible: true,
    reason: "eligible",
    slot,
    monthsPaid,
    monthsRemaining: Math.min(pricing.introductoryMonths - monthsPaid, pricing.introductoryMonths - slot)
  };
}

/** The price and period of the next checkout for the chosen plan. */
export function quoteVendorSubscription(subscription, plan, now) {
  const pricing = VENDOR_SUBSCRIPTION_PRICING;
  const periodStartAt = resolveNextPeriodStart(subscription, now);
  if (plan === "yearly") {
    return {
      plan: "yearly", tier: "annual", amountGhs: pricing.annualPriceGhs, amountSubunit: pricing.annualPriceGhs * 100,
      introductorySlot: null, periodStartAt, periodEndAt: new Date(periodStartAt.getTime() + pricing.annualPeriodDays * DAY_MS)
    };
  }
  const offer = resolveIntroductoryOffer(subscription, now);
  const amountGhs = offer.eligible ? pricing.introductoryMonthlyPriceGhs : pricing.standardMonthlyPriceGhs;
  return {
    plan: "monthly", tier: offer.eligible ? "introductory" : "standard", amountGhs, amountSubunit: amountGhs * 100,
    introductorySlot: offer.eligible ? offer.slot : null, periodStartAt,
    periodEndAt: new Date(periodStartAt.getTime() + pricing.monthlyPeriodDays * DAY_MS)
  };
}

/** The only amount a stored checkout may be verified for. NaN never matches. */
export function expectedPaymentAmountSubunit(payment) {
  const pricing = VENDOR_SUBSCRIPTION_PRICING;
  const yearly = payment?.plan === "yearly";
  const tier = payment?.pricingTier;
  if (tier === undefined || tier === null) return (yearly ? pricing.legacyYearlyPriceGhs : pricing.legacyMonthlyPriceGhs) * 100;
  if (tier === "annual" && yearly) return pricing.annualPriceGhs * 100;
  if (tier === "standard" && !yearly) return pricing.standardMonthlyPriceGhs * 100;
  if (tier === "introductory" && !yearly) return pricing.introductoryMonthlyPriceGhs * 100;
  return Number.NaN;
}

/** The subscription fields a verified payment writes, or a conflict that needs manual review. */
export function applyVerifiedVendorPayment(subscription, payment, now) {
  const pricing = VENDOR_SUBSCRIPTION_PRICING;
  const yearly = payment.plan === "yearly";
  const plan = yearly ? "yearly" : "monthly";
  const tier = payment.pricingTier === undefined || payment.pricingTier === null ? "legacy" : payment.pricingTier;
  const amountSubunit = expectedPaymentAmountSubunit(payment);
  if (!Number.isFinite(amountSubunit)) return { ok: false, conflict: "unknown_pricing_tier" };
  const periodStartAt = resolveNextPeriodStart(subscription, now);
  const periodEndAt = new Date(periodStartAt.getTime() + (yearly ? pricing.annualPeriodDays : pricing.monthlyPeriodDays) * DAY_MS);
  const set = {
    "vendorSubscription.status": "active",
    "vendorSubscription.currency": pricing.currency,
    "vendorSubscription.monthlyPriceGhs": pricing.standardMonthlyPriceGhs,
    "vendorSubscription.introductoryMonthlyPriceGhs": pricing.introductoryMonthlyPriceGhs,
    "vendorSubscription.yearlyPriceGhs": pricing.annualPriceGhs,
    "vendorSubscription.plan": plan,
    "vendorSubscription.lastPaidPlan": plan,
    "vendorSubscription.lastPaidTier": tier,
    "vendorSubscription.lastPaidAmountGhs": amountSubunit / 100,
    "vendorSubscription.lastPaymentReference": payment.reference,
    "vendorSubscription.lastPaidPeriodStartAt": periodStartAt,
    "vendorSubscription.currentPeriodEndAt": periodEndAt,
    "vendorSubscription.updatedAt": now
  };
  if (tier === "introductory") {
    const offer = resolveIntroductoryOffer(subscription, now);
    if (!offer.eligible) return { ok: false, conflict: offer.reason };
    set["vendorSubscription.introductoryMonthsPaid"] = offer.monthsPaid + 1;
    set["vendorSubscription.introductoryStartedAt"] = toDate(subscription?.introductoryStartedAt) || periodStartAt;
    set["vendorSubscription.introductoryLastSlotPaid"] = offer.slot;
  }
  return { ok: true, plan, tier, amountGhs: amountSubunit / 100, periodStartAt, periodEndAt, set };
}
