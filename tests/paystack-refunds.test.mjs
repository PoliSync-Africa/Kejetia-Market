import test from "node:test";
import assert from "node:assert/strict";
import {
  buildPaystackRefundReference,
  normalizePaystackRefundStatus,
  submitPaystackRefund,
  toPaystackMinorUnits,
} from "../src/lib/paystack-refunds.mjs";

const CASE_ID = "0123456789abcdef01234567";
const REFERENCE = buildPaystackRefundReference(CASE_ID);

function response(status, payload) {
  return new Response(JSON.stringify(payload), {
    status,
    headers: { "content-type": "application/json" },
  });
}

test("GHS amounts convert to Paystack's minor currency unit without rounding excess decimals", () => {
  assert.equal(toPaystackMinorUnits(12.34), 1234);
  assert.equal(toPaystackMinorUnits(0.01), 1);
  assert.throws(() => toPaystackMinorUnits(0), RangeError);
  assert.throws(() => toPaystackMinorUnits(-1), RangeError);
  assert.throws(() => toPaystackMinorUnits(1.239), RangeError);
  assert.throws(() => toPaystackMinorUnits(Number.NaN), RangeError);
});

test("refund references are stable, valid, and tied to one 24-character case ID", () => {
  assert.equal(buildPaystackRefundReference(CASE_ID), REFERENCE);
  assert.match(REFERENCE, /^kmrefund_[a-f0-9]{24}$/);
  assert.ok(REFERENCE.length >= 8 && REFERENCE.length <= 64);
  assert.throws(() => buildPaystackRefundReference("not-a-case"), TypeError);
});

test("Paystack refund statuses map explicitly without treating queued requests as processed", () => {
  assert.equal(normalizePaystackRefundStatus("pending"), "pending");
  assert.equal(normalizePaystackRefundStatus("processing"), "processing");
  assert.equal(normalizePaystackRefundStatus("needs-attention"), "needs_attention");
  assert.equal(normalizePaystackRefundStatus("processed"), "processed");
  assert.equal(normalizePaystackRefundStatus("failed"), "failed");
  assert.equal(normalizePaystackRefundStatus("unrecognised"), "provider_outcome_unknown");
});

test("submits exact amount and stable reference and preserves pending provider state", async () => {
  let requestUrl;
  let requestInit;
  const result = await submitPaystackRefund({
    secretKey: "test-secret-not-a-real-key",
    transactionReference: "PAY-ORDER-123",
    amountMinor: 1234,
    currency: "GHS",
    refundReference: REFERENCE,
    customerNote: "Approved buyer dispute refund",
    merchantNote: `Case ${CASE_ID}; authorised amount GHS 12.34`,
  }, async (url, init) => {
    requestUrl = String(url);
    requestInit = init;
    return response(200, {
      status: true,
      message: "Refund has been queued for processing",
      data: { id: 901, reference: REFERENCE, status: "pending", expected_at: "2026-11-30T00:00:00Z" },
    });
  });

  assert.equal(requestUrl, "https://api.paystack.co/refund");
  assert.equal(requestInit.method, "POST");
  assert.equal(requestInit.headers.Authorization, "Bearer test-secret-not-a-real-key");
  const body = JSON.parse(requestInit.body);
  assert.equal(body.transaction, "PAY-ORDER-123");
  assert.equal(body.amount, 1234);
  assert.equal(body.currency, "GHS");
  assert.equal(body.reference, REFERENCE);
  assert.equal(result.outcome, "accepted");
  assert.equal(result.status, "pending");
  assert.equal(result.providerRefundId, "901");
});

test("a duplicate reference is fetched instead of creating a differently referenced refund", async () => {
  const calls = [];
  const result = await submitPaystackRefund({
    secretKey: "test-secret",
    transactionReference: "PAY-ORDER-123",
    amountMinor: 1234,
    currency: "GHS",
    refundReference: REFERENCE,
    customerNote: "Approved buyer dispute refund",
    merchantNote: "Authorized refund",
  }, async (url, init) => {
    calls.push({ url: String(url), method: init.method });
    if (init.method === "POST") return response(409, { status: false, message: "A refund with reference already exists" });
    return response(200, {
      status: true,
      data: [{ id: 902, reference: REFERENCE, status: "processed" }],
    });
  });

  assert.deepEqual(calls.map((call) => call.method), ["POST", "GET"]);
  assert.equal(result.outcome, "accepted");
  assert.equal(result.status, "processed");
  assert.equal(calls[1].url, `https://api.paystack.co/refund?reference=${encodeURIComponent(REFERENCE)}`);
});

test("an ambiguous network result is not falsely reported as failed or processed", async () => {
  let calls = 0;
  const result = await submitPaystackRefund({
    secretKey: "test-secret",
    transactionReference: "PAY-ORDER-123",
    amountMinor: 1234,
    currency: "GHS",
    refundReference: REFERENCE,
    customerNote: "Approved buyer dispute refund",
    merchantNote: "Authorized refund",
  }, async (_url, init) => {
    calls += 1;
    if (init.method === "POST") throw new Error("simulated timeout");
    return response(200, { status: true, data: [] });
  });
  assert.equal(calls, 2);
  assert.equal(result.outcome, "unknown");
  assert.equal(result.status, "provider_outcome_unknown");
});

test("explicit provider rejection is reported as a rejected request", async () => {
  const result = await submitPaystackRefund({
    secretKey: "test-secret",
    transactionReference: "PAY-ORDER-123",
    amountMinor: 1234,
    currency: "GHS",
    refundReference: REFERENCE,
    customerNote: "Approved buyer dispute refund",
    merchantNote: "Authorized refund",
  }, async () => response(400, { status: false, message: "Invalid transaction reference" }));
  assert.equal(result.outcome, "rejected");
  assert.equal(result.status, "failed");
  assert.match(result.message, /Invalid transaction reference/);
});
