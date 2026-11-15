import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

const refundRoute = await readFile(new URL("../src/app/api/super-admin/refunds/route.ts", import.meta.url), "utf8");
const reconcileRoute = await readFile(new URL("../src/app/api/super-admin/refunds/reconcile/route.ts", import.meta.url), "utf8");
const disputesRoute = await readFile(new URL("../src/app/api/super-admin/disputes/route.ts", import.meta.url), "utf8");
const disputesPage = await readFile(new URL("../src/app/super-admin/disputes/page.tsx", import.meta.url), "utf8");
const webhook = await readFile(new URL("../src/app/api/payments/paystack/webhook/route.ts", import.meta.url), "utf8");

test("refund initiation requires recent Super Admin MFA and buyer-favourable dispute resolution", () => {
  assert.match(refundRoute, /getCurrentSuperAdmin\(\{ requireRecentMfa: true \}\)/);
  assert.match(refundRoute, /status: "resolved_buyer"/);
  assert.match(refundRoute, /disputeStatus !== "resolved_buyer"/);
  assert.match(refundRoute, /"payment\.status": "paid"/);
  assert.match(refundRoute, /"payment\.provider": "paystack"/);
});

test("refund amount is bounded by original order payment and reservations are atomic", () => {
  assert.match(refundRoute, /amountSubunit > totalSubunit/);
  assert.match(refundRoute, /refunds\.committedSubunit/);
  assert.match(refundRoute, /session\.withTransaction/);
  assert.match(refundRoute, /\$lte: totalSubunit - amountSubunit/);
});

test("idempotency keys and provider references prevent duplicate refund requests", () => {
  assert.match(refundRoute, /uniq_refund_idempotency_key/);
  assert.match(refundRoute, /uniq_refund_provider_reference/);
  assert.match(refundRoute, /Existing refund request returned; no duplicate provider request was sent/);
  assert.match(refundRoute, /reference: providerReference/);
  assert.match(refundRoute, /reconciliation_required/);
});

test("immediate provider terminal statuses stay pending until atomic reconciliation applies accounting", () => {
  assert.match(refundRoute, /Never commit a provider terminal status before the accounting transaction runs/);
  assert.match(refundRoute, /status: "pending",\s*providerStatus: payload\.data\.status/);
  assert.match(reconcileRoute, /providerStatus === "failed"/);
  assert.match(reconcileRoute, /providerStatus === "processed"/);
});

test("incomplete successful HTTP responses keep refund reservations held for reconciliation", () => {
  assert.match(refundRoute, /provider_response_incomplete_or_unverifiable/);
  assert.match(refundRoute, /providerResponse\.ok && \(/);
  assert.match(refundRoute, /status: "reconciliation_required"/);
  assert.match(refundRoute, /reservation remains held for reconciliation; do not submit a new refund request/);
  assert.match(refundRoute, /Number\(payload\.data\.amount\) !== amountSubunit/);
  assert.match(refundRoute, /providerResponse\.status >= 500 \|\| providerResponse\.status === 409/);
});

test("refund is not described as complete until Paystack reports processed", () => {
  assert.match(refundRoute, /not complete until Paystack reports the processed status/);
  assert.match(webhook, /"refund\.processed": "processed"/);
  assert.match(webhook, /"refund\.failed": "failed"/);
  assert.match(webhook, /refunds\.totalRefundedSubunit/);
  assert.match(webhook, /refunds\.committedSubunit/);
});

test("provider refund status webhooks require the existing Paystack signature verification", () => {
  assert.ok(webhook.indexOf('verifyPaystackSignature(rawBody') < webhook.indexOf("const refundEvents"));
  assert.match(webhook, /Refund status could not be saved/);
  assert.match(webhook, /payment_refund_status_updated/);
  assert.match(webhook, /transaction_reference/);
  assert.match(webhook, /candidates\.length > 1/);
});

test("Super Admin dispute UI exposes refund initiation and local refund status", () => {
  assert.match(disputesPage, /Initiate Paystack refund/);
  assert.match(disputesPage, /refunds\?\.length/);
  assert.match(disputesPage, /idempotencyKey: key/);
  assert.match(disputesRoute, /payment_refunds/);
  assert.match(disputesRoute, /orderId: String\(item\.orderId \|\| ""\)/);
});

test("manual reconciliation fetches the exact Paystack refund reference without creating another refund", () => {
  assert.ok(reconcileRoute.includes("getCurrentSuperAdmin({ requireRecentMfa: true })"));
  assert.ok(reconcileRoute.includes('method: "GET"'));
  assert.ok(reconcileRoute.includes("/refund?reference=${encodeURIComponent(reference)}"));
  assert.ok(reconcileRoute.includes("matches.length !== 1"));
  assert.ok(reconcileRoute.includes("providerAmount !== expectedAmount"));
  assert.ok(reconcileRoute.includes("providerCurrency !== expectedCurrency"));
  assert.doesNotMatch(reconcileRoute, /method:\s*["\x27]POST["\x27]/);
});

test("reconciliation applies processed and failed financial changes atomically and only once", () => {
  assert.ok(reconcileRoute.includes("session.withTransaction"));
  assert.ok(reconcileRoute.includes('previousStatus === "processed" || previousStatus === "failed"'));
  assert.ok(reconcileRoute.includes("refunds.committedSubunit"));
  assert.ok(reconcileRoute.includes("refunds.totalRefundedSubunit"));
  assert.ok(reconcileRoute.includes("payment_refund_reconciled"));
  assert.match(disputesPage, /Reconcile with Paystack/);
  assert.ok(disputesPage.includes("/refunds/reconcile"));
});
