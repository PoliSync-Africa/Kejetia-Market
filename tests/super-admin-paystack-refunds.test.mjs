import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { verifyPaystackRefundResponse } from "../src/lib/paystack-refund-response.mjs";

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

test("immediate processed refunds apply financial accounting atomically", () => {
  assert.match(refundRoute, /verifiedProviderRefund\.status === "processed"/);
  assert.match(refundRoute, /completionSession\.withTransaction/);
  assert.match(refundRoute, /"refunds\.totalRefundedSubunit": totalRefundedSubunit/);
  assert.match(refundRoute, /immediateProviderCompletion: true/);
  assert.match(refundRoute, /status: "reconciliation_required"/);
  assert.match(reconcileRoute, /providerStatus === "failed"/);
  assert.match(reconcileRoute, /providerStatus === "processed"/);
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
  assert.match(reconcileRoute, /status === "done" \? "processed" : status/);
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


test("unverified successful refund responses remain held for reconciliation", () => {
  const validation = refundRoute.indexOf("const verifiedProviderRefund");
  const accept = refundRoute.indexOf("if (verifiedProviderRefund)", validation);
  const uncertain = refundRoute.indexOf("if (providerResponse.ok)", accept);
  const rejection = refundRoute.indexOf("const failSession = client.startSession()", uncertain);
  assert.ok(validation >= 0 && validation < accept && accept < uncertain && uncertain < rejection,
    "verify the complete response before accepting it, and hold any other 2xx response before rejection logic");
  assert.match(refundRoute, /provider_response_incomplete_or_unverifiable/);
  assert.match(refundRoute, /status: "reconciliation_required"/);
  assert.match(refundRoute, /do not submit another refund request/);
  assert.match(refundRoute, /verifyPaystackRefundResponse\(payload/);
});

const expectedProviderRefund = {
  reference: "kmr-refund-12345678",
  amountSubunit: 12500,
  currency: "GHS",
  transactionReference: "payment-ref-123"
};

function validProviderRefund(overrides = {}) {
  return {
    status: true,
    message: "Refund queued",
    data: {
      id: 1234,
      reference: expectedProviderRefund.reference,
      amount: expectedProviderRefund.amountSubunit,
      currency: expectedProviderRefund.currency,
      status: "pending",
      transaction: { reference: expectedProviderRefund.transactionReference },
      ...overrides
    }
  };
}

test("Paystack refund response verifier accepts matching response and normalizes status", () => {
  const verified = verifyPaystackRefundResponse(validProviderRefund({ status: " PROCESSING " }), expectedProviderRefund);
  assert.deepEqual(verified, { status: "processing", id: "1234", message: "Refund queued" });
  const immediateDone = verifyPaystackRefundResponse(validProviderRefund({ status: " done " }), expectedProviderRefund);
  assert.deepEqual(immediateDone, { status: "processed", id: "1234", message: "Refund queued" });
  assert.match(refundRoute, /immediateProviderCompletion: true/);
  assert.match(refundRoute, /refund total was recorded atomically/);
});

test("Paystack refund response verifier rejects missing or malformed success bodies", () => {
  for (const payload of [
    null,
    {},
    { status: false, data: validProviderRefund().data },
    { status: true },
    { status: true, data: [] },
    validProviderRefund({ status: "" }),
    validProviderRefund({ reference: "" }),
    validProviderRefund({ amount: undefined }),
    validProviderRefund({ currency: undefined }),
    validProviderRefund({ transaction: undefined })
  ]) {
    assert.equal(verifyPaystackRefundResponse(payload, expectedProviderRefund), null);
  }
});

test("Paystack refund response verifier rejects mismatched reference, amount, currency, status or transaction", () => {
  for (const overrides of [
    { reference: "different-refund-reference" },
    { amount: 12499 },
    { currency: "USD" },
    { status: "unknown-status" },
    { transaction: { reference: "different-payment-reference" } }
  ]) {
    assert.equal(verifyPaystackRefundResponse(validProviderRefund(overrides), expectedProviderRefund), null);
  }
});

test("Paystack refund response verifier rejects invalid expected reservations", () => {
  assert.equal(verifyPaystackRefundResponse(validProviderRefund(), { ...expectedProviderRefund, amountSubunit: 0 }), null);
  assert.equal(verifyPaystackRefundResponse(validProviderRefund(), { ...expectedProviderRefund, reference: "" }), null);
});
