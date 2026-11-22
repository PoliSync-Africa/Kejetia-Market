import test from "node:test";
import assert from "node:assert/strict";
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
  assert.match(initialize, /plan === "yearly" \? 1050 : 100/);
  assert.match(initialize, /amountSubunit = amountGhs \* 100/);
  assert.match(initialize, /metadata: \{ purpose: "vendor_subscription", plan/);
  assert.match(verify, /plan === "yearly" \? 105000 : 10000/);
  assert.match(verify, /Number\(payment\.amountSubunit\) !== expectedAmountSubunit/);
  assert.match(verify, /periodDays = plan === "yearly" \? 365 : 30/);
  assert.match(webhook, /subscriptionPlan === "yearly" \? 105000 : 10000/);
  assert.match(webhook, /periodDays = subscriptionPlan === "yearly" \? 365 : 30/);
  assert.match(verify, /status: "manual_review"/);
  assert.match(webhook, /payment.status === "paid".*NextResponse.json/);
  assert.match(verify, /subscriptionDeactivatedAt:.*\$exists: true/);
  assert.match(webhook, /subscriptionDeactivatedAt:.*\$exists: true/);
});

test("trial begins on approval and vendor panel discloses pricing and advance reminder", () => {
  assert.match(approval, /trialStartedAt": reviewedAt/);
  assert.match(approval, /trialEndAt = new Date\(reviewedAt\.getTime\(\) \+ 30 \* 24 \* 60 \* 60 \* 1000\)/);
  assert.match(status, /renewalReminderDays: 7/);
  assert.match(panel, /GH₵1,050/);
  assert.match(panel, /GH₵100/);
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
  assert.match(catalogue, /periodEnd > new Date\(\)/);
  assert.match(detail, /periodEnd <= new Date\(\)/);
  assert.match(sellerProducts, /subscriptionEnd <= new Date\(\)/);
});

test("legacy vendor transition preserves paid periods and handles expired listings safely", () => {
  assert.match(cron, /_id: "vendor_subscription_transition"/);
  assert.match(cron, /endsAt: new Date\(now\.getTime\(\) \+ 30 \* 86400000\)/);
  assert.match(cron, /transitionPeriodApplied": true/);
  assert.match(cron, /transitionPeriodApplied.*\$ne: true/);
  assert.match(cron, /existingEnd > transition\.endsAt/);
  assert.match(cron, /currentPeriodEndAt": nextEnd/);
  assert.match(cron, /existingStatus === "expired"/);
  assert.match(cron, /existingEnd && existingEnd <= now/);
  assert.match(cron, /transition_window_ended/);
  assert.match(cron, /subscriptionDeactivatedAt: \{ \$exists: true \}/);
  assert.match(cron, /\$unset: \{ subscriptionDeactivatedAt: "" \}/);
});
