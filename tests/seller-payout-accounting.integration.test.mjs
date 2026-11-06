import test from "node:test";
import assert from "node:assert/strict";
import { MongoClient, ObjectId } from "mongodb";
import { ensureSellerPayoutAccounting, holdSellerPayoutsForManualReview, markSellerPayoutsEligibleForSettlement } from "../src/lib/seller-payout-accounting.ts";

const uri = process.env.PAYOUT_TEST_MONGODB_URI;
const dbName = process.env.PAYOUT_TEST_MONGODB_DB;

test("real MongoDB payout accounting integration (explicit opt-in)", async (t) => {
  if (!uri || !dbName) {
    t.skip("Set PAYOUT_TEST_MONGODB_URI and PAYOUT_TEST_MONGODB_DB to run isolated integration tests.");
    return;
  }

  // Fail closed: this harness must never connect to the production Cluster0.
  let parsed;
  try {
    parsed = new URL(uri);
  } catch {
    throw new Error("PAYOUT_TEST_MONGODB_URI must be a valid MongoDB connection URI.");
  }
  const allowedHosts = new Set(["127.0.0.1", "localhost", "::1", "[::1]"]);
  if (!allowedHosts.has(parsed.hostname.toLowerCase()) ||
      dbName !== "kejetia_payout_test") {
    throw new Error("Refusing database integration test: only loopback MongoDB / kejetia_payout_test is allowed.");
  }

  const client = new MongoClient(uri, {
    serverSelectionTimeoutMS: 8000,
    appName: "KejetiaPayoutAccountingIntegrationTest",
    maxPoolSize: 4
  });
  const orderId = new ObjectId();
  const db = client.db(dbName);
  const split = {
    sellerId: `integration-seller-${orderId.toString()}`,
    sellerName: "Payout Integration Test Seller",
    gross: 100,
    platformFee: 3.7,
    sellerNet: 96.3
  };

  try {
    await client.connect();
    const first = await ensureSellerPayoutAccounting(db, orderId, [split], "GHS");
    assert.deepEqual(first, { records: 1, reconciled: true });

    // Simulate duplicate payment-webhook deliveries, including concurrency.
    const retries = await Promise.all(Array.from({ length: 5 }, () =>
      ensureSellerPayoutAccounting(db, orderId, [split], "GHS")
    ));
    assert.equal(retries.every((result) => result.reconciled), true);

    const payoutRecords = await db.collection("seller_payouts")
      .find({ orderId }).toArray();
    const payoutEvents = await db.collection("seller_payout_events")
      .find({ orderId }).toArray();
    assert.equal(payoutRecords.length, 1, "exactly one payout entitlement should exist");
    assert.equal(payoutEvents.length, 1, "exactly one entitlement event should exist");
    assert.equal(payoutRecords[0].status, "held_pending_delivery_confirmation",
      "payment verification must hold the entitlement until delivery is confirmed");
    assert.equal(payoutRecords[0].sellerNet, 96.3);

    const now = new Date("2026-11-06T12:00:00.000Z");
    const eligibility = await markSellerPayoutsEligibleForSettlement(
      db, orderId, [split.sellerId], now, undefined, "timeout_fallback"
    );
    const eligibilityRetry = await markSellerPayoutsEligibleForSettlement(
      db, orderId, [split.sellerId], now, undefined, "timeout_fallback"
    );
    assert.deepEqual(eligibility, { transitioned: 1, reconciled: true });
    assert.deepEqual(eligibilityRetry, { transitioned: 0, reconciled: true });

    const eligibleRecord = await db.collection("seller_payouts").findOne({ orderId });
    const allEvents = await db.collection("seller_payout_events").find({ orderId }).toArray();
    assert.equal(eligibleRecord?.status, "eligible_pending_settlement");
    assert.equal(allEvents.length, 2, "one entitlement event and one eligibility event should exist");
    assert.equal(allEvents.filter((event) => event.eventType === "eligibility_recorded").length, 1);
    assert.equal(allEvents.find((event) => event.eventType === "eligibility_recorded")?.source, "timeout_fallback");

    const reversalAt = new Date("2026-11-06T12:05:00.000Z");
    const reversalSession = client.startSession();
    try {
      let reversalResult;
      await reversalSession.withTransaction(async () => {
        reversalResult = await holdSellerPayoutsForManualReview(
          db, orderId, reversalAt, reversalSession
        );
      });
      assert.deepEqual(reversalResult, { heldCount: 1, auditedCount: 1 });
    } finally {
      await reversalSession.endSession();
    }

    const heldPayout = await db.collection("seller_payouts").findOne({ orderId });
    const reversalEvents = await db.collection("seller_payout_events").find({
      orderId, eventType: "reversal_hold_recorded"
    }).toArray();
    assert.equal(heldPayout?.status, "held_pending_manual_review");
    assert.equal(heldPayout?.blockedReason, "verified_payment_reversal");
    assert.equal(heldPayout?.payoutEligibleAt, undefined);
    assert.equal(reversalEvents.length, 1);
    assert.equal(reversalEvents[0].previousPayoutStatus, "eligible_pending_settlement");
    assert.equal(reversalEvents[0].source, "paystack_reversal_webhook");

    const retrySession = client.startSession();
    try {
      let retryResult;
      await retrySession.withTransaction(async () => {
        retryResult = await holdSellerPayoutsForManualReview(
          db, orderId, new Date("2026-11-06T12:06:00.000Z"), retrySession
        );
      });
      assert.deepEqual(retryResult, { heldCount: 0, auditedCount: 0 });
    } finally {
      await retrySession.endSession();
    }
    assert.equal(
      await db.collection("seller_payout_events").countDocuments({ orderId, eventType: "reversal_hold_recorded" }),
      1,
      "repeated reversal callbacks must not duplicate the reversal audit event"
    );
  } finally {
    // Delete only records keyed by this run's random ObjectId.
    if (client.topology?.isConnected?.() || client.topology) {
      await db.collection("seller_payout_events").deleteMany({ orderId }).catch(() => {});
      await db.collection("seller_payouts").deleteMany({ orderId }).catch(() => {});
    }
    await client.close().catch(() => {});
  }
});
