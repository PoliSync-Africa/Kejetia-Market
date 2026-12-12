import test from "node:test";
import assert from "node:assert/strict";
import { MongoClient, ObjectId } from "mongodb";
import { ensureSellerPayoutAccounting } from "../src/lib/seller-payout-accounting.ts";

const enabled = process.env.RUN_DELIVERY_INTEGRATION === "true";
const baseUrl = process.env.DELIVERY_TEST_BASE_URL || "http://127.0.0.1:3000";
const secret = process.env.CRON_SECRET;
const originSecret = process.env.ORIGIN_VERIFY_SECRET;
const originHeaders = { "x-kejetia-origin-verify": originSecret || "" };
const uri = process.env.MONGODB_URI;
const dbName = process.env.MONGODB_DB || "kejetia_delivery_api_test";

test("auto-confirm-delivery route authenticates, guards payouts, commits, and rolls back", {
  skip: !enabled ? "Set RUN_DELIVERY_INTEGRATION=true to run against an isolated test database." : false,
  timeout: 90_000
}, async () => {
  assert.ok(secret, "test-only CRON_SECRET is required");
  assert.ok(originSecret && originSecret.length >= 32, "test-only ORIGIN_VERIFY_SECRET is required");
  assert.ok(uri, "isolated MONGODB_URI is required");
  assert.notEqual(dbName, "kejetia_market", "refusing to run against the production database name");

  const client = new MongoClient(uri, { serverSelectionTimeoutMS: 8_000 });
  await client.connect();
  const db = client.db(dbName);
  const orders = db.collection("orders");
  const reconciliation = db.collection("payment_reconciliation");
  const ledger = db.collection("financial_ledger");
  const ids = {
    eligible: new ObjectId(),
    disputed: new ObjectId(),
    reversed: new ObjectId(),
    recent: new ObjectId(),
    unpaid: new ObjectId()
  };
  const now = Date.now();
  const old = new Date(now - 26 * 60 * 60 * 1000);
  const recent = new Date(now - 2 * 60 * 60 * 1000);
  const tracking = (updatedAt) => ({
    status: "delivered",
    updatedAt,
    senderName: "Synthetic Sender",
    senderPhone: "+233000000000",
    vehicle: "Test van",
    deliveryTime: "10:00",
    from: "Test origin",
    to: "Test destination"
  });
  const makeOrder = (key, overrides = {}) => {
    const sellerId = `seller-${key}`;
    return {
      _id: ids[key],
      status: "processing",
      createdAt: new Date(now - 48 * 60 * 60 * 1000),
      updatedAt: new Date(now - 48 * 60 * 60 * 1000),
      payment: {
        status: key === "unpaid" ? "pending" : "paid",
        provider: key === "reversed" ? "paystack" : "test",
        ...(key === "reversed" ? { reference: "TEST-REVERSAL-INTEGRATION" } : {})
      },
      sellerDeliveryTracking: { [sellerId]: tracking(key === "recent" ? recent : old) },
      financial: {
        sellerPayoutStatus: "held_pending_delivery_confirmation",
        itemAllocations: [{
          itemId: `item-${key}`,
          sellerId,
          payoutStatus: "held_pending_delivery_confirmation",
          deliveryStatus: "seller_marked_delivered"
        }]
      },
      ...overrides
    };
  };

  try {
    await db.dropDatabase();
    await orders.insertMany([
      makeOrder("eligible"),
      makeOrder("disputed", { dispute: { status: "open" } }),
      makeOrder("reversed"),
      makeOrder("recent"),
      makeOrder("unpaid")
    ]);
    for (const key of ["eligible", "disputed", "reversed", "recent", "unpaid"]) {
      await ensureSellerPayoutAccounting(db, ids[key], [{
        sellerId: `seller-${key}`,
        sellerName: `Synthetic Seller ${key}`,
        gross: 100,
        platformFee: 5,
        sellerNet: 95
      }], "GHS");
    }
    await reconciliation.insertOne({
      provider: "paystack",
      reference: "TEST-REVERSAL-INTEGRATION",
      reversalAfterOrderPaid: true,
      reason: "integration_test_reversal_fixture",
      createdAt: new Date()
    });

    const unauthorized = await fetch(`${baseUrl}/api/cron/auto-confirm-delivery`, { method: "POST", headers: originHeaders });
    assert.equal(unauthorized.status, 401, "request without bearer token must be rejected");

    const wrongToken = await fetch(`${baseUrl}/api/cron/auto-confirm-delivery`, {
      method: "POST",
      headers: { ...originHeaders, authorization: "Bearer wrong-test-secret" }
    });
    assert.equal(wrongToken.status, 401, "incorrect bearer token must be rejected");

    // Force the ledger write to fail. Because order and ledger changes share a
    // transaction, the eligible order must remain held after this request.
    await db.createCollection("financial_ledger", {
      validator: { $jsonSchema: { bsonType: "object", required: ["integrationOnlyField"] } },
      validationLevel: "strict",
      validationAction: "error"
    });

    const rollbackResponse = await fetch(`${baseUrl}/api/cron/auto-confirm-delivery`, {
      method: "POST",
      headers: { ...originHeaders, authorization: `Bearer ${secret}` }
    });
    assert.equal(rollbackResponse.status, 200);
    const rollbackBody = await rollbackResponse.json();
    assert.equal(rollbackBody.processedOrders, 0, "forced ledger failure must not report a committed order");
    const afterRollback = await orders.findOne({ _id: ids.eligible });
    assert.equal(afterRollback?.financial?.itemAllocations?.[0]?.payoutStatus, "held_pending_delivery_confirmation",
      "order update must roll back when ledger persistence fails");
    assert.equal(await ledger.countDocuments({ orderId: ids.eligible }), 0,
      "failed transaction must not leave a ledger row");
    const payoutAfterRollback = await db.collection("seller_payouts").findOne({ orderId: ids.eligible });
    assert.equal(payoutAfterRollback?.status, "held_pending_delivery_confirmation",
      "payout accounting must roll back with the order and financial ledger");

    await db.dropCollection("financial_ledger");
    const successResponse = await fetch(`${baseUrl}/api/cron/auto-confirm-delivery`, {
      method: "POST",
      headers: { ...originHeaders, authorization: `Bearer ${secret}` }
    });
    assert.equal(successResponse.status, 200);
    const successBody = await successResponse.json();
    assert.equal(successBody.ok, true);
    assert.equal(successBody.processedOrders, 1, "only the eligible synthetic order should commit");
    assert.equal(successBody.eligibleAllocations, 1);
    assert.equal(successBody.message.includes("No payout or transfer was initiated"), true);

    const committed = await orders.findOne({ _id: ids.eligible });
    assert.equal(committed?.financial?.itemAllocations?.[0]?.payoutStatus, "eligible_pending_settlement");
    assert.equal(committed?.financial?.itemAllocations?.[0]?.deliveryStatus, "auto_confirmed_after_timeout");
    assert.ok(committed?.financial?.itemAllocations?.[0]?.payoutEligibleAt);
    assert.equal(committed?.financial?.sellerPayoutStatus, "eligible_pending_settlement");
    assert.equal(await ledger.countDocuments({ orderId: ids.eligible, type: "sale", sellerPayoutStatus: "eligible_pending_settlement" }), 1,
      "successful transaction must persist one eligible sale ledger row");
    const eligiblePayout = await db.collection("seller_payouts").findOne({ orderId: ids.eligible });
    assert.equal(eligiblePayout?.status, "eligible_pending_settlement",
      "timeout fallback must synchronize the seller payout accounting record in the same transaction");
    assert.equal(await db.collection("seller_payout_events").countDocuments({
      orderId: ids.eligible, eventType: "eligibility_recorded", source: "timeout_fallback"
    }), 1, "timeout fallback must write one idempotent eligibility event");

    for (const key of ["disputed", "reversed", "recent", "unpaid"]) {
      const unchanged = await orders.findOne({ _id: ids[key] });
      assert.equal(unchanged?.financial?.itemAllocations?.[0]?.payoutStatus, "held_pending_delivery_confirmation",
        `${key} fixture must remain ineligible`);
      assert.equal(await ledger.countDocuments({ orderId: ids[key] }), 0,
        `${key} fixture must not receive a ledger eligibility row`);
      const payout = await db.collection("seller_payouts").findOne({ orderId: ids[key] });
      assert.equal(payout?.status, "held_pending_delivery_confirmation",
        `${key} fixture payout must remain held`);
    }
    assert.equal(await reconciliation.countDocuments({ reference: "TEST-REVERSAL-INTEGRATION" }), 1,
      "reversal fixture remains present during verification");
  } finally {
    await db.dropDatabase().catch(() => {});
    await client.close();
  }
});
