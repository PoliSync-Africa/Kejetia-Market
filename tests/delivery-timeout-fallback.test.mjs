import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const read = (path) => readFileSync(new URL(path, import.meta.url), "utf8");
const fallback = read("../src/app/api/cron/auto-confirm-delivery/route.ts");
const workflow = read("../.github/workflows/auto-confirm-delivery-timeout.yml");

test("24-hour delivery fallback is authenticated and scheduled", () => {
  assert.match(fallback, /process\.env\.CRON_SECRET/);
  assert.match(fallback, /timingSafeEqual/);
  assert.match(fallback, /if \(!authorized\(request\)\)/);
  assert.match(fallback, /FALLBACK_HOURS = 24/);
  assert.match(workflow, /cron:\s*"\*\/15 \* \* \* \*"/);
  assert.match(workflow, /secrets\.CRON_SECRET/);
  assert.match(workflow, /Authorization: Bearer \$CRON_SECRET/);
  assert.match(workflow, /api\/cron\/auto-confirm-delivery/);
});

test("fallback requires verified payment, complete delivered tracking, and 24 elapsed hours", () => {
  assert.match(fallback, /order\.payment\?\.status !== "paid"/);
  assert.match(fallback, /tracking\.status !== "delivered"/);
  assert.match(fallback, /deliveredAt > cutoff/);
  for (const field of ["senderName", "senderPhone", "vehicle", "deliveryTime", "from", "to"]) {
    assert.ok(fallback.includes(`"${field}"`), `required delivery field ${field}`);
  }
  assert.match(fallback, /hasActiveDispute\(order\)/);
  assert.match(fallback, /BLOCKING_DISPUTE_STATES/);
});

test("fallback blocks verified payment reversals and only updates payout eligibility", () => {
  assert.match(fallback, /webhook_verified_terminal_status_reversed/);
  assert.match(fallback, /reversalAfterOrderPaid/);
  assert.match(fallback, /observations: \{ \$elemMatch: \{ status: "reversed" \} \}/);
  assert.match(fallback, /held_pending_delivery_confirmation/);
  assert.match(fallback, /eligible_pending_settlement/);
  assert.match(fallback, /auto_confirmed_after_timeout/);
  assert.match(fallback, /financial_ledger/);
  assert.match(fallback, /No payout or transfer was initiated/);
  assert.doesNotMatch(fallback, /paystack\.co\/transfer|initiateTransfer|transfer\.recipient/);
});

test("fallback uses transactions, conditional updates, and never releases disputed or terminal orders", () => {
  assert.match(fallback, /session\.withTransaction/);
  assert.match(fallback, /arrayFilters/);
  assert.match(fallback, /status: \{ \$nin: TERMINAL_ORDER_STATES \}/);
  assert.match(fallback, /"dispute\.status": \{ \$nin: BLOCKING_DISPUTE_STATES \}/);
  assert.match(fallback, /disputeStatus: \{ \$nin: BLOCKING_DISPUTE_STATES \}/);
  assert.match(fallback, /payoutStatus: "held_pending_delivery_confirmation"/);
});

test("known Paystack reversals are excluded before the batch limit to prevent candidate starvation", () => {
  const reversalLookup = fallback.indexOf('from: "payment_reconciliation"');
  const reversalFilter = fallback.indexOf('blockingReversals: { $size: 0 }');
  const batchLimit = fallback.indexOf("$limit: 100");
  assert.ok(reversalLookup >= 0, "candidate pipeline joins known payment reversals");
  assert.ok(reversalFilter > reversalLookup, "reversed candidates are excluded in the pipeline");
  assert.ok(batchLimit > reversalFilter, "reversal filtering must occur before the batch limit");
  assert.ok(fallback.includes('{ $eq: ["$$provider", "paystack"] }'));
  assert.ok(fallback.includes('{ $eq: ["$provider", "$$provider"] }'));
  assert.ok(fallback.includes('{ $eq: ["$reference", "$$reference"] }'));
  assert.match(fallback, /\$map:\s*\{[\s\S]*?input: \{ \$ifNull: \["\$observations", \[\] \] \}/);
});

test("candidate selection filters by eligible delivery before applying the batch limit", () => {
  assert.match(fallback, /const candidates = await orders\.aggregate/);
  assert.match(fallback, /trackingEntries: \{ \$objectToArray:/);
  assert.match(fallback, /\$eq: \["\$\$entry\.k", "\$allocations\.sellerId"\]/);
  assert.match(fallback, /\$eq: \["\$\$entry\.v\.status", "delivered"\]/);
  assert.match(fallback, /FALLBACK_HOURS \* 60 \* 60 \* 1000/);
  assert.match(fallback, /\$limit: 100/);
  assert.doesNotMatch(fallback, /orders\.find\(\{[\s\S]*?\}\)\.sort\(\{ updatedAt: 1 \}\)\.limit\(100\)/);
  assert.match(fallback, /disputeStatus: \{ \$nin: BLOCKING_DISPUTE_STATES \}/);
  const eligibleFilter = fallback.indexOf("input: \"$trackingEntries\"");
  const batchLimit = fallback.indexOf("$limit: 100");
  assert.ok(eligibleFilter >= 0 && batchLimit > eligibleFilter,
    "eligibility filtering must occur before limiting the candidate batch");
});
