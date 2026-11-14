import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const read = (path) => readFileSync(new URL(path, import.meta.url), "utf8");
const endpoint = read("../src/app/api/super-admin/disputes/refund/route.ts");
const disputesApi = read("../src/app/api/super-admin/disputes/route.ts");
const disputesPage = read("../src/app/super-admin/disputes/page.tsx");
const webhook = read("../src/app/api/payments/paystack/webhook/route.ts");
const client = read("../src/lib/paystack-refunds.mjs");
const endpoint = read("../src/app/api/super-admin/disputes/refund/route.ts");

test("refund authorization requires recent Super Admin MFA and a buyer-favourable saved decision", () => {
  assert.match(endpoint, /getCurrentSuperAdmin\(\{ requireRecentMfa: true \}\)/);
  assert.match(endpoint, /status: "resolved_buyer"/);
  assert.match(endpoint, /PAYSTACK_SECRET_KEY/);
  assert.match(endpoint, /order\.payment\?\.provider !== "paystack"/);
  assert.match(endpoint, /order\.payment\?\.status !== "paid"/);
});

test("refund amount is validated in GHS minor units and cannot exceed remaining order value", () => {
  assert.match(endpoint, /toPaystackMinorUnits\(amountGhs\)/);
  assert.match(endpoint, /amountMinor > orderTotalMinor/);
  assert.match(endpoint, /reservedMinor \+ amountMinor > orderTotalMinor/);
  assert.match(endpoint, /refundReservationVersion/);
  assert.match(endpoint, /createIndex\(\{ caseId: 1 \}, \{ unique: true/);
  assert.match(endpoint, /createIndex\(\{ providerReference: 1 \}, \{ unique: true/);
});

test("refund reservation is written before Paystack is called and keeps the same provider reference on retry", () => {
  const saveIndex = endpoint.indexOf("await refundCollection.insertOne(record, { session })");
  const callIndex = endpoint.indexOf("await submitPaystackRefund({");
  assert.ok(saveIndex !== -1 && callIndex !== -1 && saveIndex < callIndex);
  assert.match(endpoint, /buildPaystackRefundReference\(caseId\)/);
  assert.match(client, /same refund reference/);
  assert.match(client, /REFUND_API_URL\}\?reference=/);
  assert.match(endpoint, /provider_outcome_unknown/);
});

test("dispute queue shows the original total and only offers explicit refunds for resolved buyer cases", () => {
  assert.match(disputesApi, /orderTotal:/);
  assert.match(disputesApi, /paymentProvider:/);
  assert.match(disputesPage, /Approved refund amount \(GHS/);
  assert.match(disputesPage, /Initiate Paystack refund/);
  assert.match(disputesPage, /queued refund is not the same as a completed refund/);
  assert.match(endpoint, /refund is not yet confirmed as processed/);
});

test("Paystack refund webhooks are signature-gated and update status without regressing processed refunds", () => {
  const signatureIndex = webhook.indexOf("verifyPaystackSignature(rawBody");
  const refundHandlerIndex = webhook.indexOf('payload.event.startsWith("refund.")');
  assert.ok(signatureIndex !== -1 && refundHandlerIndex !== -1 && signatureIndex < refundHandlerIndex);
  assert.match(webhook, /refund_reference/);
  assert.match(webhook, /transaction_reference/);
  assert.match(webhook, /\["processed", "reversed"\]\.includes\(currentStatus\)/);
  assert.match(webhook, /payment_refunds/);
  assert.match(webhook, /refundStatus: status/);
});

test("refund lifecycle never marks an order refunded until processed refund amounts cover the order total", () => {
  assert.match(endpoint, /status === "processed"/);
  assert.match(endpoint, /refundedMinor >= preflight\.orderTotalMinor/);
  assert.match(endpoint, /orderUpdate\.status = "refunded"/);
  assert.match(webhook, /refundedMinor >= totalMinor/);
  assert.match(webhook, /orderUpdate\.status = "refunded"/);
});
