import test from "node:test";
import assert from "node:assert/strict";
import { createHmac, randomBytes } from "node:crypto";
import { MongoClient, ObjectId } from "mongodb";

const enabled = process.env.RUN_PAYMENT_REFUND_INTEGRATION === "true";
const baseUrl = process.env.PAYMENT_REFUND_TEST_BASE_URL || "http://127.0.0.1:3100";
const mockUrl = process.env.KEJETIA_TEST_PAYSTACK_MOCK_URL || "http://127.0.0.1:43117";
const uri = process.env.MONGODB_URI;
const dbName = process.env.MONGODB_DB || "";
const secret = "kejetia-e2e-not-a-real-secret";

async function readJson(response) {
  const body = await response.text();
  try { return body ? JSON.parse(body) : {}; } catch { return { body }; }
}

function signedPayload(payload) {
  const body = JSON.stringify(payload);
  return {
    body,
    signature: createHmac("sha512", secret).update(body).digest("hex")
  };
}

async function postWebhook(payload, signatureOverride) {
  const signed = signedPayload(payload);
  return fetch(new URL("/api/payments/paystack/webhook", baseUrl), {
    method: "POST",
    headers: {
      "content-type": "application/json",
      "x-kejetia-origin-verify": process.env.ORIGIN_VERIFY_SECRET || "",
      "x-paystack-signature": signatureOverride ?? signed.signature
    },
    body: signed.body,
    cache: "no-store"
  });
}

test("synthetic Paystack payment and refund webhooks are signed, idempotent, and financially consistent", {
  skip: !enabled ? "Run from CI with isolated MongoDB and the loopback synthetic Paystack server." : false,
  timeout: 120_000
}, async () => {
  assert.ok(uri, "isolated MONGODB_URI is required");
  assert.equal(dbName, "kejetia_shopping_journey_test", "refusing to run against any non-disposable database");
  assert.equal(process.env.PAYSTACK_SECRET_KEY, secret, "test must use the synthetic provider key");
  assert.equal(process.env.KEJETIA_TEST_PAYSTACK_MOCK_ENABLED, "true");
  assert.equal(new URL(mockUrl).hostname, "127.0.0.1");
  const parsed = new URL(uri);
  assert.ok(["127.0.0.1", "localhost", "[::1]"].includes(parsed.hostname), "refusing remote MongoDB");

  const client = new MongoClient(uri, { serverSelectionTimeoutMS: 8000, appName: "KejetiaPaymentRefundE2E" });
  await client.connect();
  const db = client.db(dbName);
  try {
    await db.dropDatabase();
    const now = new Date();
    const orderId = new ObjectId();
    const reference = `KM-E2E-${randomBytes(8).toString("hex")}`;
    const init = await fetch(new URL("/transaction/initialize", mockUrl), {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ reference, amount: 10000, currency: "GHS", email: "buyer@example.test" })
    });
    assert.equal(init.status, 200, "synthetic provider should accept test transaction initialization");

    await db.collection("orders").insertOne({
      _id: orderId, buyerId: new ObjectId(), status: "pending_payment",
      subtotal: 100, shippingFee: 0, deliveryFee: 0, tax: 0, discount: 0,
      total: 100, currency: "GHS", platformFee: 5, platformFeeBps: 500,
      items: [{ productId: new ObjectId(), name: "Synthetic product", sellerId: "e2e-seller", sellerName: "E2E seller", unitPrice: 100, quantity: 1, platformFeeBps: 500 }],
      payment: { provider: "paystack", reference, status: "pending" }, createdAt: now, updatedAt: now
    });

    const chargeEvent = { event: "charge.success", data: { reference, amount: 10000, currency: "GHS" } };
    const invalidSignature = await postWebhook(chargeEvent, "invalid-signature");
    assert.equal(invalidSignature.status, 401, "invalid signatures must be rejected before processing");
    const payment = await postWebhook(chargeEvent);
    assert.equal(payment.status, 200, await payment.text());
    const duplicatePayment = await postWebhook(chargeEvent);
    assert.equal(duplicatePayment.status, 200, "duplicate charge webhook should be safely acknowledged");
    let order = await db.collection("orders").findOne({ _id: orderId });
    assert.equal(order?.status, "paid");
    assert.equal(order?.payment?.status, "paid");
    assert.equal(order?.financial?.ledgerStatus, "recorded");
    assert.equal(await db.collection("financial_ledger").countDocuments({ orderId, type: "sale" }), 1);
    assert.equal(await db.collection("seller_payouts").countDocuments({ orderId }), 1);

    const processedId = new ObjectId();
    const failedId = new ObjectId();
    await db.collection("orders").updateOne({ _id: orderId }, { $set: {
      "refunds.committedSubunit": 8000, "refunds.totalRefundedSubunit": 0
    }});
    await db.collection("payment_refunds").insertMany([
      { _id: processedId, orderId, reference: `refund-processed-${processedId}`, provider: "paystack", providerTransactionReference: reference, amountSubunit: 5000, currency: "GHS", status: "processing", createdAt: now },
      { _id: failedId, orderId, reference: `refund-failed-${failedId}`, provider: "paystack", providerTransactionReference: reference, amountSubunit: 3000, currency: "GHS", status: "processing", createdAt: now }
    ]);

    const processedEvent = (amount = 5000, currency = "GHS") => ({
      event: "refund.processed",
      data: { reference: `refund-processed-${processedId}`, refund_reference: `refund-processed-${processedId}`, transaction_reference: reference, amount, currency }
    });
    const mismatch = await postWebhook(processedEvent(4900, "GHS"));
    assert.equal(mismatch.status, 409, "refund amount mismatch must not change local state");
    assert.equal((await db.collection("payment_refunds").findOne({ _id: processedId }))?.status, "processing");
    const currencyMismatch = await postWebhook(processedEvent(5000, "USD"));
    assert.equal(currencyMismatch.status, 409, "refund currency mismatch must not change local state");

    const processedResponses = await Promise.all(Array.from({ length: 4 }, () => postWebhook(processedEvent())));
    assert.ok(processedResponses.every(response => response.status === 200), "concurrent duplicate processed events should be acknowledged");
    order = await db.collection("orders").findOne({ _id: orderId });
    assert.equal(order?.refunds?.totalRefundedSubunit, 5000, "processed refund must be counted exactly once");
    assert.equal(order?.refunds?.committedSubunit, 8000, "processed reservations remain in cumulative committed amount");
    assert.equal(await db.collection("admin_audit_log").countDocuments({ targetId: processedId, action: "payment_refund_status_updated" }), 1);

    const failedEvent = {
      event: "refund.failed",
      data: { reference: `refund-failed-${failedId}`, refund_reference: `refund-failed-${failedId}`, transaction_reference: reference, amount: 3000, currency: "GHS" }
    };
    const failedResponses = await Promise.all(Array.from({ length: 4 }, () => postWebhook(failedEvent)));
    assert.ok(failedResponses.every(response => response.status === 200), "concurrent duplicate failed events should be acknowledged");
    order = await db.collection("orders").findOne({ _id: orderId });
    assert.equal(order?.refunds?.committedSubunit, 5000, "failed refund reservation must be released only once");
    assert.equal(order?.refunds?.totalRefundedSubunit, 5000, "failed refund must not increase refunded totals");
    assert.equal((await db.collection("payment_refunds").findOne({ _id: failedId }))?.status, "failed");
    assert.equal(await db.collection("admin_audit_log").countDocuments({ targetId: failedId, action: "payment_refund_status_updated" }), 1);
  } finally {
    await db.dropDatabase().catch(() => {});
    await client.close();
  }
});
