import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const read = path => readFileSync(new URL(path, import.meta.url), "utf8");
const onboarding = read("../src/app/seller/onboarding/page.tsx");
const signup = read("../src/app/api/auth/signup/route.ts");
const onboardApi = read("../src/app/api/seller/onboard/route.ts");
const approval = read("../src/app/api/super-admin/seller-applications/route.ts");
const initialize = read("../src/app/api/seller/subscription/initialize/route.ts");
const subscriptionPanel = read("../src/components/VendorSubscriptionPanel.tsx");
const verify = read("../src/app/api/seller/subscription/verify/route.ts");
const webhook = read("../src/app/api/payments/paystack/webhook/route.ts");
const expiry = read("../src/app/api/cron/expire-vendor-subscriptions/route.ts");
const catalogue = read("../src/app/api/products/route.ts");
const productDetail = read("../src/app/api/products/[id]/route.ts");
const attributionApi = read("../src/app/api/super-admin/attribution/route.ts");
const attributionPage = read("../src/app/super-admin/attribution/page.tsx");
const migration = read("../scripts/grant-existing-vendor-trials.mjs");

test("vendor registration requires referral attribution and an explanation when Other is selected", () => {
  assert.match(onboarding, /Where did you hear about Kejetia Online Mall\? <strong>Required<\/strong>/);
  assert.match(onboarding, /if \(!form\.referralSource\)/);
  assert.match(onboarding, /<select value=\{form\.referralSource\} onChange=\{\(event\) => update\("referralSource", event\.target\.value as ReferralSource \| ""\)\} required>/);
  assert.match(signup, /if \(wantsSeller && !referralSource\)/);
  assert.match(signup, /if \(wantsSeller && !REFERRAL_SOURCES\.includes/);
  assert.match(onboardApi, /if \(!referralSource\)/);
  assert.match(onboardApi, /if \(!allowedReferralSources\.includes/);
  assert.match(onboarding, /onChange=\{\(event\) => update\("referralSource", event\.target\.value as ReferralSource \| ""\)\}/);
  assert.match(onboarding, /referralOther: form\.referralSource === "other" \? form\.referralOther\.trim\(\) : ""/);
  assert.match(onboarding, /form\.referralSource === "other"/);
  assert.match(signup, /Please specify where you heard about Kejetia Online Mall/);
  assert.match(onboardApi, /Please specify where you heard about Kejetia Online Mall/);
});

test("vendor registration offers a same-number option and validates a separate WhatsApp number when selected", () => {
  assert.match(onboarding, /Use one phone number for both calls and WhatsApp/);
  assert.match(onboarding, /!form\.whatsappSameAsPhone && <label className="field-label">WhatsApp contact number/);
  assert.match(onboarding, /placeholder="\+233xxxxxxxxx"[\s\S]*?required/);
  assert.match(onboarding, /GhanaPostGPS digital address <span className="muted">\(optional\)<\/span>/);
  assert.match(onboarding, /Stock \/ dispatch address <span className="muted">\(optional\)<\/span>/);
  assert.doesNotMatch(onboarding, /ghanaPostGpsAddress[^\n]*required|dispatchLocation[^\n]*required/i);
  assert.doesNotMatch(signup, /!sellerDetails\.ghanaPostGpsAddress \|\| !sellerDetails\.shopLocation \|\| !sellerDetails\.dispatchLocation/);
  assert.match(signup, /leave it blank to offer phone contact only/);
  assert.match(onboardApi, /leave it blank to offer phone contact only/);
  assert.doesNotMatch(onboardApi, /if \(!whatsappPhone\)/);
  assert.match(onboarding, /whatsappSameAsPhone/);
  assert.match(onboarding, /whatsappPhone/);
  assert.match(signup, /whatsappPhone/);
  assert.match(onboardApi, /whatsappPhone/);
  assert.match(onboardApi, /if \(!whatsappSameAsPhone && submittedWhatsappPhone && !whatsappPhone\)/);
  assert.match(onboardApi, /!shopLocation \|\| !storeName/);
  assert.doesNotMatch(onboardApi, /!ghanaPostGpsAddress \|\| !shopLocation \|\| !dispatchLocation/);
  assert.match(productDetail, /https|vendorContact/);
  assert.match(read("../src/app/HomePageClient.tsx"), /https:\/\/wa\.me\//);
  assert.match(read("../src/app/HomePageClient.tsx"), /tel:/);
});

test("approved vendor applications wait for their first approved listing before the 30-day trial", () => {
  assert.match(approval, /pending_first_listing/);
  assert.match(approval, /awaitingFirstListing/);
  assert.match(approval, /hasCurrentPaidSubscription/);
});

test("monthly and yearly subscription checkout and verification bind exact GHS prices", () => {
  assert.match(initialize, /quoteVendorSubscription\(/);
  assert.match(initialize, /amountSubunit = amountGhs \* 100/);
  assert.match(initialize, /purpose: "vendor_subscription", plan/);
  assert.match(verify, /expectedAmountSubunit = expectedPaymentAmountSubunit\(payment\)/);
  assert.match(verify, /Number\(data\.amount\) !== expectedAmountSubunit/);
  assert.match(webhook, /expectedSubscriptionAmount = expectedPaymentAmountSubunit\(payment\)/);
  assert.match(verify, /String\(data\.currency \|\| ""\)\.toUpperCase\(\) !== "GHS"/);
  assert.match(webhook, /reference\.startsWith\("vendor-sub-"\)/);
  assert.match(webhook, /vendor_subscription_amount_currency_mismatch/);
});

test("expired subscriptions deactivate active listings and public routes enforce entitlement", () => {
  assert.match(expiry, /status: "inactive"/);
  assert.match(expiry, /vendorSubscription\.currentPeriodEndAt/);
  assert.match(catalogue, /vendorSubscription/);
  assert.match(productDetail, /Product not found/);
});

test("existing vendor transition rollout is dry-run by default and applies one one-time 30-day window", () => {
  assert.match(migration, /const apply = process\.argv\.includes\("--apply"\)/);
  assert.match(migration, /DRY RUN ONLY/);
  assert.match(migration, /_id: "vendor_subscription_transition"/);
  assert.match(migration, /transitionDurationDays: 30/);
  assert.match(migration, /"vendorSubscription\.transitionPeriodApplied": \{ \$ne: true \}/);
  assert.match(migration, /transitionEndsAt: endsAt/);
});

test("attribution reporting requires recent Super Admin verification", () => {
  assert.match(attributionApi, /getCurrentSuperAdmin\(\{ requireRecentMfa: true \}\)/);
  assert.match(attributionApi, /sourceCounts/);
  assert.match(attributionPage, /Vendor registration attribution/);
  assert.match(read("../src/app/super-admin/page.tsx"), /href: "\/super-admin\/attribution"/);
});


test("successful subscription renewal restores only listings disabled by subscription expiry", () => {
  for (const handler of [verify, webhook]) {
    assert.match(handler, /subscriptionDeactivatedAt: \{ \$exists: true \}/);
    assert.match(handler, /\$unset: \{ subscriptionDeactivatedAt: "" \}/);
    assert.match(handler, /status: "active"/);
  }
  assert.match(expiry, /subscriptionDeactivatedAt: now/);
});

test("subscription checkout treats uncertain provider starts as unresolved and serializes concurrent starts", () => {
  assert.match(initialize, /status: "initialization_unknown"/);
  assert.match(initialize, /vendor_subscription_checkout_locks/);
  assert.match(initialize, /pendingAfterLock/);
  assert.match(initialize, /Recheck while holding the lock/);
  assert.match(initialize, /leaseUntil/);
  assert.match(initialize, /error\.code === 11000/);
  assert.match(initialize, /status: \{ \$in: \["initializing", "initialization_unknown", "pending"\] \}/);
  assert.doesNotMatch(initialize, /status: "pending", createdAt: \{ \$gt: new Date\(now\.getTime\(\) - 15 \* 60 \* 1000\) \}/,
    "a pending provider checkout must not be treated as abandoned solely because it is older than 15 minutes");
  assert.match(verify, /String\(data\.reference \|\| ""\) !== reference/);
  assert.match(verify, /new Set\(\["failed", "abandoned"\]\)/);
  assert.match(verify, /providerTerminalAt/);
  assert.match(verify, /This checkout remains unresolved/);
  assert.match(initialize, /reference: pending\.reference/);
  assert.match(initialize, /Select its original plan to resume it/);
  assert.match(initialize, /if \(pendingPlan !== plan\) return NextResponse\.json\(\{ error:/);
  const planMismatchResponses = initialize.match(/if \(pendingPlan !== plan\) return NextResponse\.json\(\{[^}]*\}/g) || [];
  assert.equal(planMismatchResponses.length, 2, "both pending-payment checks must guard plan mismatches");
  for (const response of planMismatchResponses) {
    assert.doesNotMatch(response, /reference\s*:/, "a plan-mismatch response must not expose a verification reference for an active checkout");
    assert.doesNotMatch(response, /authorizationUrl\s*:/, "a plan-mismatch response must not return a checkout URL for a different selected plan");
  }
  assert.match(subscriptionPanel, /unresolvedReference/);
  assert.match(subscriptionPanel, /Verify previous payment/);
  assert.match(subscriptionPanel, /data\.terminal === true/);
  assert.match(subscriptionPanel, /Paystack has not confirmed a terminal outcome/);
});
