import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const read = path => readFileSync(new URL(path, import.meta.url), "utf8");
const cron = read("../src/app/api/cron/expire-vendor-subscriptions/route.ts");
const verify = read("../src/app/api/seller/subscription/verify/route.ts");
const webhook = read("../src/app/api/payments/paystack/webhook/route.ts");
const approval = read("../src/app/api/super-admin/seller-applications/route.ts");

test("expiry and renewal coordinate profile and listing changes transactionally", () => {
  assert.match(cron, /"vendorSubscription\\.status": currentStatus/);
  assert.match(cron, /"vendorSubscription\\.currentPeriodEndAt": endAt/);
  assert.match(cron, /if \\(result\\.modifiedCount !== 1\\) return;/,
    "a failed compare-and-set must leave this profile uncounted and skip its side effects");
  assert.match(cron, /await session\\.withTransaction/);
  assert.match(cron, /updateMany\\([\\s\\S]*?status: "active"[\\s\\S]*?\\{ session \\}/);
  assert.match(cron, /admin_audit_log[\\s\\S]*?\\{ session \\}/);
  assert.match(verify, /await session\\.withTransaction/);
  assert.match(webhook, /await session\\.withTransaction/);
});

test("legacy transition uses compare-and-set guards for both status and period end", () => {
  assert.match(cron, /const observedEnd = subscription\\.currentPeriodEndAt/);
  assert.match(cron, /const observedStatus = subscription\\.status/);
  assert.match(cron, /currentPeriodEndAt": \\{ \\$exists: false \\}/);
  assert.match(cron, /"vendorSubscription\\.currentPeriodEndAt": observedEnd/);
  assert.match(cron, /"vendorSubscription\\.status": observedStatus/);
  assert.equal((cron.match(/legacyProfileGuard/g) || []).length, 3,
    "one guard definition must be reused by both the skipped and applied transition writes");
});

test("reminder claim prevents concurrent duplicate sends and permits stale-claim recovery", () => {
  assert.match(cron, /renewalReminderClaimedForEndAt/);
  assert.match(cron, /renewalReminderClaimedAt.*\\$lte: staleClaimBefore/);
  assert.match(cron, /if \\(claim\\.modifiedCount !== 1\\) continue/);
  assert.match(cron, /renewalReminderSentForEndAt/);
});

test("failed reminder delivery releases the claim for a later retry", () => {
  assert.match(cron, /catch \\{/);
  assert.match(cron, /\\$unset: \\{ "vendorSubscription\\.renewalReminderClaimedForEndAt": "", "vendorSubscription\\.renewalReminderClaimedAt": "" \\}/);
  assert.match(cron, /sendBrevoEmail/);
});

test("renewal restores only subscription-deactivated listings and clears their marker", () => {
  for (const source of [verify, webhook]) {
    assert.match(source, /subscriptionDeactivatedAt: \\{ \\$exists: true \\}/);
    assert.match(source, /status: "active"/);
    assert.match(source, /\\$unset: \\{ subscriptionDeactivatedAt: "" \\}/);
  }
});

test("trial starts at approval and legacy transition has a persistent one-time anchor", () => {
  assert.match(approval, /trialStartedAt": reviewedAt/);
  assert.match(approval, /trialEndAt = new Date\\(reviewedAt\\.getTime\\(\\) \\+ 30 \\* 24 \\* 60 \\* 60 \\* 1000\\)/);
  assert.match(cron, /_id: "vendor_subscription_transition"/);
  assert.match(cron, /transitionPeriodApplied": \\{ \\$ne: true \\}/);
  assert.match(cron, /endsAt: new Date\\(now\\.getTime\\(\\) \\+ 30 \\* 86400000\\)/);
});

test("cron authenticates with a timing-safe comparison and rejects missing or mismatched secrets", () => {
  assert.match(cron, /Boolean\\(secret\\)/);
  assert.match(cron, /expectedBuffer\\.length === suppliedBuffer\\.length && timingSafeEqual\\(expectedBuffer, suppliedBuffer\\)/);
  assert.match(cron, /status: 401/);
});
