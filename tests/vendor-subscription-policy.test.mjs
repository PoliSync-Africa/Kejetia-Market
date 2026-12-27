import test from "node:test";
import assert from "node:assert/strict";
import { decideLegacyVendorTransition } from "../src/lib/vendor-subscription-transition-policy.ts";
import { readFileSync } from "node:fs";

const read = (path) => readFileSync(new URL(path, import.meta.url), "utf8");
const initialize = read("../src/app/api/seller/subscription/initialize/route.ts");
const verify = read("../src/app/api/seller/subscription/verify/route.ts");
const webhook = read("../src/app/api/payments/paystack/webhook/route.ts");
const approval = read("../src/app/api/super-admin/seller-applications/route.ts");
const status = read("../src/app/api/seller/subscription/status/route.ts");
const panel = read("../src/components/VendorSubscriptionPanel.tsx");
const cron = read("../src/app/api/cron/expire-vendor-subscriptions/route.ts");
const catalogue = read("../src/app/api/products/route.ts");
const detail = read("../src/app/api/products/[id]/route.ts");
const sellerProducts = read("../src/app/api/seller/products/route.ts");

test("Paystack checkout supports both approved subscription plans", () => {
  assert.match(initialize, /parsed\.value\.plan === "yearly"/);
  assert.match(initialize, /quoteVendorSubscription\(/);
  assert.match(initialize, /amountSubunit = amountGhs \* 100/);
  assert.match(initialize, /metadata: \{ purpose: "vendor_subscription", plan/);
  assert.match(verify, /expectedAmountSubunit = expectedPaymentAmountSubunit\(payment\)/);
  assert.match(verify, /Number\(payment\.amountSubunit\) !== expectedAmountSubunit/);
  assert.match(verify, /applyVerifiedVendorPayment\(/);
  assert.match(webhook, /expectedSubscriptionAmount = expectedPaymentAmountSubunit\(payment\)/);
  assert.match(webhook, /applyVerifiedVendorPayment\(/);
  assert.match(verify, /status: "manual_review"/);
  assert.match(webhook, /if \(payment\.status === "paid"\) \{[\s\S]*?return NextResponse\.json\(\{ ok: true \}\)/, "duplicate paid webhook delivery must be acknowledged idempotently");
  assert.match(verify, /if \(payment\.status === "paid"\) \{[\s\S]*?return NextResponse\.json\(\{ paid: true/, "duplicate callback verification must return the already-paid result");
  assert.match(verify, /subscriptionDeactivatedAt:.*\$exists: true/);
  assert.match(webhook, /subscriptionDeactivatedAt:.*\$exists: true/);
});

test("trial begins at first listing approval and vendor panel discloses pricing and advance reminder", () => {
  assert.match(read("../src/app/api/admin/products/route.ts"), /"vendorSubscription\.trialStartedAt": trial\.trialStartedAt/);
  assert.match(approval, /pending_first_listing/);
  assert.match(status, /renewalReminderDays: 7/);
  assert.match(panel, /GH₵960/);
  assert.match(panel, /GH₵85/);
  assert.match(panel, /Renewal reminder/);
});

test("expiry is immediate, listings are hidden, and reminders are deduplicated", () => {
  assert.match(cron, /currentPeriodEndAt": \{ \$type: "date", \$lte: now \}/);
  assert.match(cron, /subscriptionDeactivatedAt: now/);
  assert.match(cron, /renewalReminderSentForEndAt/);
  assert.match(cron, /renewalReminderClaimedForEndAt/);
  assert.match(cron, /staleClaimBefore/);
  assert.match(cron, /renewalReminderClaimedAt.*\$lte: staleClaimBefore/);
  assert.match(cron, /sendBrevoEmail/);
  assert.match(catalogue, /"vendorSubscription\.currentPeriodEndAt": \{ \$gt: catalogueNow \}/);
  assert.match(detail, /periodEnd <= new Date\(\)/);
  assert.match(sellerProducts, /subscriptionEnd <= new Date\(\)/);
});


const fixedNow = new Date("2026-11-22T12:00:00.000Z");
const transitionEnd = new Date("2026-12-22T12:00:00.000Z");

test("legacy transition grants an eligible profile only through the shared deadline", () => {
  assert.deepEqual(decideLegacyVendorTransition({
    now: fixedNow, transitionEndsAt: transitionEnd, existingEnd: null, existingStatus: undefined
  }), { kind: "grant", status: "active", endAt: transitionEnd, transitionPeriod: true });
});

test("legacy transition preserves a longer valid paid period and status", () => {
  const paidEnd = new Date("2027-02-01T00:00:00.000Z");
  assert.deepEqual(decideLegacyVendorTransition({
    now: fixedNow, transitionEndsAt: transitionEnd, existingEnd: paidEnd, existingStatus: "trial"
  }), { kind: "grant", status: "trial", endAt: paidEnd, transitionPeriod: false });
});

test("legacy transition skips explicitly expired subscriptions", () => {
  assert.deepEqual(decideLegacyVendorTransition({
    now: fixedNow, transitionEndsAt: transitionEnd,
    existingEnd: new Date("2027-01-01T00:00:00.000Z"), existingStatus: "expired"
  }), { kind: "skip", reason: "existing_subscription_expired" });
});

test("legacy transition skips lapsed active and trial periods even if status is stale", () => {
  for (const status of ["active", "trial"]) {
    assert.deepEqual(decideLegacyVendorTransition({
      now: fixedNow, transitionEndsAt: transitionEnd,
      existingEnd: new Date("2026-11-22T11:59:59.999Z"), existingStatus: status
    }), { kind: "skip", reason: "existing_subscription_expired" });
  }
});

test("legacy transition skips at or after the shared transition deadline", () => {
  assert.deepEqual(decideLegacyVendorTransition({
    now: transitionEnd, transitionEndsAt: transitionEnd,
    existingEnd: null, existingStatus: undefined
  }), { kind: "skip", reason: "transition_window_ended" });
});

test("cron persists policy decisions and restores only expiry-deactivated listings", () => {
  assert.match(cron, /decideLegacyVendorTransition\(/);
  assert.match(cron, /transitionPeriodApplied": true/);
  assert.match(cron, /transitionPeriodApplied.*\$ne: true/);
  assert.match(cron, /currentPeriodEndAt": nextEnd/);
  assert.match(cron, /subscriptionDeactivatedAt: \{ \$exists: true \}/);
  assert.match(cron, /\$unset: \{ subscriptionDeactivatedAt: "" \}/);
});
