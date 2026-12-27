import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import {
  VENDOR_SUBSCRIPTION_PRICING, applyVerifiedVendorPayment, expectedPaymentAmountSubunit,
  isAwaitingFirstListing, quoteVendorSubscription, resolveIntroductoryOffer, vendorTrialWindow
} from "../src/lib/vendor-subscription-pricing.mjs";

const read = (path) => readFileSync(new URL(path, import.meta.url), "utf8");
const DAY = 86400000;
const now = new Date("2026-12-17T10:30:00.000Z");
const days = (n, from = now) => new Date(from.getTime() + n * DAY);
// Apply a verified payment the way the server stores it, so later quotes see it.
function pay(subscription, plan, at) {
  const quote = quoteVendorSubscription(subscription, plan, at);
  const applied = applyVerifiedVendorPayment(subscription, { plan, pricingTier: quote.tier, reference: "vendor-sub-test" }, at);
  assert.equal(applied.ok, true);
  const next = { ...subscription };
  for (const [key, value] of Object.entries(applied.set)) next[key.replace("vendorSubscription.", "")] = value;
  return { quote, applied, next };
}

test("published prices: GH₵45 introductory for 3 months, GH₵85 monthly, GH₵960 yearly, 30-day trial", () => {
  assert.equal(VENDOR_SUBSCRIPTION_PRICING.introductoryMonthlyPriceGhs, 45);
  assert.equal(VENDOR_SUBSCRIPTION_PRICING.introductoryMonths, 3);
  assert.equal(VENDOR_SUBSCRIPTION_PRICING.standardMonthlyPriceGhs, 85);
  assert.equal(VENDOR_SUBSCRIPTION_PRICING.annualPriceGhs, 960);
  assert.equal(VENDOR_SUBSCRIPTION_PRICING.trialDays, 30);
});

test("the trial runs 30 days from the exact approval time of the first listing", () => {
  const approvedAt = new Date("2026-12-17T15:42:11.000Z");
  const trial = vendorTrialWindow(approvedAt);
  assert.equal(trial.trialStartedAt.toISOString(), "2026-12-17T15:42:11.000Z");
  assert.equal(trial.trialEndsAt.toISOString(), "2027-01-16T15:42:11.000Z");
});

test("a vendor with no approved listing has no trial and nothing to pay; a started trial is never 'awaiting' again", () => {
  assert.equal(isAwaitingFirstListing({ status: "pending_first_listing" }), true);
  assert.equal(isAwaitingFirstListing({ status: "pending_first_listing", trialStartedAt: now }), false);
  assert.equal(isAwaitingFirstListing({ status: "expired", currentPeriodEndAt: days(-5) }), false);
  assert.equal(isAwaitingFirstListing(undefined), false);
});

test("each introductory month is charged GH₵45 on its own, never GH₵120 upfront", () => {
  const quote = quoteVendorSubscription({ status: "trial", currentPeriodEndAt: days(3) }, "monthly", now);
  assert.equal(quote.tier, "introductory");
  assert.equal(quote.amountGhs, 45);
  assert.equal(quote.amountSubunit, 4500);
  assert.equal(quote.periodEndAt.getTime() - quote.periodStartAt.getTime(), 30 * DAY);
});

test("three paid introductory months, then the standard GH₵85 applies", () => {
  let subscription = { status: "trial", currentPeriodEndAt: days(2) };
  const charged = [];
  let at = now;
  for (let month = 0; month < 5; month++) {
    const { quote, next } = pay(subscription, "monthly", at);
    charged.push(quote.amountGhs);
    subscription = next;
    at = days(-1, subscription.currentPeriodEndAt); // renews one day before each expiry
  }
  assert.deepEqual(charged, [45, 45, 45, 85, 85]);
  assert.equal(subscription.introductoryMonthsPaid, 3);
});

test("a missed introductory month is lost and cannot be banked", () => {
  const first = pay({ status: "trial", currentPeriodEndAt: now }, "monthly", now);
  assert.equal(first.quote.amountGhs, 45);
  // Month two passes unpaid; the vendor returns during month three.
  const late = days(65);
  const third = pay(first.next, "monthly", late);
  assert.equal(third.quote.amountGhs, 45);
  assert.equal(third.next.introductoryMonthsPaid, 2);
  // The skipped month does not come back: the next month is the standard price.
  const fourth = quoteVendorSubscription(third.next, "monthly", days(-1, third.next.currentPeriodEndAt));
  assert.equal(fourth.tier, "standard");
  assert.equal(fourth.amountGhs, 85);
});

test("after all three introductory opportunities pass unpaid, the price is GH₵85", () => {
  const first = pay({ status: "trial", currentPeriodEndAt: now }, "monthly", now);
  const quote = quoteVendorSubscription(first.next, "monthly", days(95));
  assert.equal(quote.amountGhs, 85);
  assert.equal(resolveIntroductoryOffer(first.next, days(95)).monthsRemaining, 0);
});

test("a vendor whose trial expired without paying keeps the introductory offer", () => {
  const quote = quoteVendorSubscription({ status: "expired", trialStartedAt: days(-200), currentPeriodEndAt: days(-170) }, "monthly", now);
  assert.equal(quote.amountGhs, 45);
  assert.equal(quote.periodStartAt.getTime(), now.getTime());
});

test("every vendor gets the introductory offer once, including vendors who paid the earlier prices", () => {
  const earlierPayer = { status: "active", plan: "monthly", lastPaidPlan: "monthly", lastPaymentReference: "vendor-sub-old", currentPeriodEndAt: days(4) };
  assert.equal(quoteVendorSubscription(earlierPayer, "monthly", now).amountGhs, 45);
  assert.equal(quoteVendorSubscription(earlierPayer, "business", now).amountGhs, 85);
  let subscription = earlierPayer;
  let at = now;
  for (let month = 0; month < 3; month++) { subscription = pay(subscription, "monthly", at).next; at = days(-1, subscription.currentPeriodEndAt); }
  assert.equal(quoteVendorSubscription(subscription, "monthly", at).amountGhs, 85);
});

test("the annual plan is GH₵960 for 12 months and never uses an introductory month", () => {
  const { quote, next } = pay({ status: "trial", currentPeriodEndAt: now }, "yearly", now);
  assert.equal(quote.tier, "annual");
  assert.equal(quote.amountGhs, 960);
  assert.equal(quote.periodEndAt.getTime() - quote.periodStartAt.getTime(), 365 * DAY);
  assert.equal(next.introductoryMonthsPaid, undefined);
});

test("a payment is verified only for the exact amount of its stored price tier", () => {
  assert.equal(expectedPaymentAmountSubunit({ plan: "monthly", pricingTier: "introductory" }), 4500);
  assert.equal(expectedPaymentAmountSubunit({ plan: "monthly", pricingTier: "standard" }), 8500);
  assert.equal(expectedPaymentAmountSubunit({ plan: "yearly", pricingTier: "annual" }), 96000);
  // Checkouts opened before the new prices keep the amount they quoted.
  assert.equal(expectedPaymentAmountSubunit({ plan: "monthly" }), 10000);
  assert.equal(expectedPaymentAmountSubunit({ plan: "yearly" }), 105000);
  // A tier that does not belong to the plan can never match a real amount.
  assert.ok(Number.isNaN(expectedPaymentAmountSubunit({ plan: "yearly", pricingTier: "introductory" })));
  assert.ok(Number.isNaN(expectedPaymentAmountSubunit({ plan: "monthly", pricingTier: "free" })));
});

test("an introductory payment for a vendor with no introductory month left is refused, not activated", () => {
  const used = { status: "active", introductoryMonthsPaid: 3, introductoryStartedAt: days(-80), currentPeriodEndAt: days(5) };
  const applied = applyVerifiedVendorPayment(used, { plan: "monthly", pricingTier: "introductory", reference: "vendor-sub-x" }, now);
  assert.equal(applied.ok, false);
});

test("the server prices the checkout and the trial starts at first listing approval", () => {
  const initialize = read("../src/app/api/seller/subscription/initialize/route.ts");
  const verify = read("../src/app/api/seller/subscription/verify/route.ts");
  const webhook = read("../src/app/api/payments/paystack/webhook/route.ts");
  const approval = read("../src/app/api/super-admin/seller-applications/route.ts");
  const listings = read("../src/app/api/admin/products/route.ts");
  assert.match(initialize, /quoteVendorSubscription\(profile\.vendorSubscription, plan, now\)/);
  assert.doesNotMatch(initialize, /parsed\.value\.(amount|price|pricingTier)/);
  assert.match(initialize, /isAwaitingFirstListing\(profile\.vendorSubscription\)/);
  for (const source of [verify, webhook]) {
    assert.match(source, /expectedPaymentAmountSubunit\(payment\)/);
    assert.match(source, /applyVerifiedVendorPayment\(/);
    assert.match(source, /mismatchReason: "introductory_entitlement_unavailable"/);
  }
  assert.doesNotMatch(approval, /"vendorSubscription\.trialStartedAt"/);
  assert.match(approval, /"vendorSubscription\.status": "pending_first_listing"/);
  assert.match(listings, /current\.status === "pending_review" && status === "active"/);
  assert.match(listings, /"vendorSubscription\.trialStartedAt": \{ \$exists: false \}/);
  assert.match(listings, /"vendorSubscription\.trialFirstApprovedListingId": targetId/);
});

test("the vendor screen shows the offer wording and states that nothing is charged automatically", () => {
  const panel = read("../src/components/VendorSubscriptionPanel.tsx");
  assert.match(panel, /Introductory plan/);
  assert.match(panel, /GH₵45<small>\/ month × 3 months/);
  assert.match(panel, /GH₵85<small>\/ month/);
  assert.match(panel, /Annual plan/);
  assert.match(panel, /GH₵960<small>\/ year/);
  assert.match(panel, /nothing is charged automatically/);
  assert.doesNotMatch(panel, /GH₵100|GH₵1,050/);
  assert.match(panel, /href="\\/seller\\?section=listings">Add your first listing · GH₵0/);
  assert.match(panel, /href="\\/seller\\?section=listings">Manage listings/);
  assert.doesNotMatch(panel, /href="\\/seller\\/listings"/);
});

test("seller onboarding keeps phone and WhatsApp separate until the vendor ticks the option", () => {
  const onboarding = read("../src/app/seller/onboarding/page.tsx");
  const personalSelling = read("../src/lib/personal-selling.ts");
  assert.match(onboarding, /useState\(false\)/);
  assert.match(onboarding, /Use one phone number for both calls and WhatsApp/);
  assert.match(personalSelling, /whatsappSameAsPhone: false/);
});
