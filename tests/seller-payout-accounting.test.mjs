import test from "node:test";
import assert from "node:assert/strict";
import { ObjectId } from "mongodb";
import { readFile } from "node:fs/promises";
import {
  buildSellerPayoutRecord,
  ensureSellerPayoutAccounting,
  getFullyEligibleSellerIdsAfterConfirmation,
  holdSellerPayoutsForManualReview,
  markSellerPayoutsEligibleForSettlement,
  sellerPayoutEventKey
} from "../src/lib/seller-payout-accounting.ts";

function makeFakeDb({ failFirstEventWrite = false } = {}) {
  const stores = new Map();
  let eventWriteFailuresRemaining = failFirstEventWrite ? 1 : 0;
  const indexes = [];
  const getStore = (name) => {
    if (!stores.has(name)) stores.set(name, []);
    return stores.get(name);
  };
  const matches = (doc, filter) => Object.entries(filter).every(([key, value]) => {
    if (key === "orderId" && doc[key]?.toString) return doc[key].toString() === value.toString();
    return doc[key] === value;
  });
  const db = {
    collection(name) {
      const rows = getStore(name);
      return {
        async createIndex(spec, options) {
          indexes.push({ name, spec, options });
          return options?.name || "index";
        },
        async updateOne(filter, update, options = {}) {
          if (name === "seller_payout_events" && eventWriteFailuresRemaining > 0) {
            eventWriteFailuresRemaining -= 1;
            throw new Error("SIMULATED_EVENT_WRITE_FAILURE");
          }
          let doc = rows.find((item) => matches(item, filter));
          if (!doc && options.upsert) {
            doc = { ...filter };
            if (update.$setOnInsert) Object.assign(doc, update.$setOnInsert);
            rows.push(doc);
            return { upsertedCount: 1, modifiedCount: 0 };
          }
          if (doc && update.$set) {
            let changed = false;
            for (const [key, value] of Object.entries(update.$set)) {
              if (doc[key] !== value) {
                doc[key] = value;
                changed = true;
              }
            }
            for (const key of Object.keys(update.$unset || {})) {
              if (Object.prototype.hasOwnProperty.call(doc, key)) {
                delete doc[key];
                changed = true;
              }
            }
            return { upsertedCount: 0, matchedCount: 1, modifiedCount: changed ? 1 : 0 };
          }
          // Mongo's $setOnInsert does not update an existing record.
          return { upsertedCount: 0, matchedCount: doc ? 1 : 0, modifiedCount: 0 };
        },
        async findOne(filter) {
          return rows.find((item) => matches(item, filter)) || null;
        },
        find(filter) {
          return { toArray: async () => rows.filter((item) => matches(item, filter)) };
        }
      };
    }
  };
  return { db, stores, indexes };
}

test("commission calculation prefers line snapshots, then saved order rate, then the 3.7% default", async () => {
  const source = await readFile(new URL("../src/lib/payments.ts", import.meta.url), "utf8");
  assert.ok(source.includes("const savedFallback = fallbackFeeBps == null ? DEFAULT_PLATFORM_FEE_BPS : Number(fallbackFeeBps);"));
  assert.ok(source.includes("const savedRate = item.platformFeeBps == null ? Number.NaN : Number(item.platformFeeBps);"));
  assert.ok(source.includes("const savedOrderFeeBps = order.platformFeeBps == null ? Number.NaN : Number(order.platformFeeBps);"));
  assert.ok(source.includes("const feeBps = Number.isSafeInteger(savedRate)"));
  assert.ok(source.includes("? savedRate\n      : defaultRate;"));
});

test("documents the 3.7% default and preserves legacy order-level commission snapshots", async () => {
  const source = await readFile(new URL("../src/lib/payments.ts", import.meta.url), "utf8");
  assert.match(source, /DEFAULT_PLATFORM_FEE_BPS = 370/);
  assert.ok(source.includes("export function calculateOrderPlatformFee(items: CommissionItem[], fallbackFeeBps = DEFAULT_PLATFORM_FEE_BPS)"));
  assert.match(source, /calculateOrderPlatformFee\(orderItems, platformFeeBps\)/);
  assert.match(source, /calculateOrderPlatformFee\(\[item\], platformFeeBps\)/);
});

const split = {
  sellerId: "seller-1",
  sellerName: "Seller One",
  gross: 100,
  platformFee: 5,
  sellerNet: 95
};

test("creates a held seller payout with correct immutable accounting amounts", () => {
  const orderId = new ObjectId();
  const record = buildSellerPayoutRecord(orderId, split, "GHS", new Date("2026-01-01T00:00:00Z"));
  assert.equal(record.orderId.toString(), orderId.toString());
  assert.equal(record.status, "held_pending_delivery_confirmation");
  assert.equal(record.currency, "GHS");
  assert.equal(record.gross, 100);
  assert.equal(record.platformFee, 5);
  assert.equal(record.sellerNet, 95);
  assert.equal(record.paidAmount, 0);
});

test("blocks payout accounting when seller identity is missing", () => {
  const record = buildSellerPayoutRecord(new ObjectId(), { ...split, sellerId: "unknown" }, "GHS");
  assert.equal(record.status, "blocked");
  assert.equal(record.blockedReason, "seller_id_missing");
});

test("rejects inconsistent seller split amounts", () => {
  assert.throws(
    () => buildSellerPayoutRecord(new ObjectId(), { ...split, sellerNet: 99 }, "GHS"),
    /INVALID_SELLER_PAYOUT_SPLIT/
  );
});

test("uses deterministic entitlement event keys", () => {
  const orderId = new ObjectId("507f1f77bcf86cd799439011");
  assert.equal(
    sellerPayoutEventKey(orderId, "seller-1"),
    "entitlement-recorded:507f1f77bcf86cd799439011:seller-1"
  );
});

test("payment retries are idempotent and preserve a later payout status", async () => {
  const { db, stores } = makeFakeDb();
  const orderId = new ObjectId();
  const first = await ensureSellerPayoutAccounting(db, orderId, [split], "GHS");
  assert.deepEqual(first, { records: 1, reconciled: true });

  const payouts = stores.get("seller_payouts");
  payouts[0].status = "eligible_pending_settlement";
  const second = await ensureSellerPayoutAccounting(db, orderId, [split], "GHS");
  assert.deepEqual(second, { records: 1, reconciled: true });
  assert.equal(payouts.length, 1);
  assert.equal(payouts[0].status, "eligible_pending_settlement");
  assert.equal(stores.get("seller_payout_events").length, 1);
});

test("reconciliation detects a mismatch against an existing entitlement", async () => {
  const { db } = makeFakeDb();
  const orderId = new ObjectId();
  await ensureSellerPayoutAccounting(db, orderId, [split], "GHS");
  await assert.rejects(
    ensureSellerPayoutAccounting(db, orderId, [{ ...split, gross: 110, platformFee: 5.5, sellerNet: 104.5 }], "GHS"),
    /SELLER_PAYOUT_RECONCILIATION_MISMATCH/
  );
});

test("rejects duplicate seller IDs before writing payout or event records", async () => {
  const { db, stores } = makeFakeDb();
  const orderId = new ObjectId();
  const duplicateSplit = { ...split, gross: 50, platformFee: 1.85, sellerNet: 48.15 };

  await assert.rejects(
    ensureSellerPayoutAccounting(db, orderId, [split, duplicateSplit], "GHS"),
    /DUPLICATE_SELLER_ID_IN_PAYOUT_SPLITS/
  );
  assert.equal((stores.get("seller_payouts") || []).length, 0);
  assert.equal((stores.get("seller_payout_events") || []).length, 0);
});

test("rejects multiple missing seller identities before they can collide as unknown", async () => {
  const { db, stores } = makeFakeDb();
  const orderId = new ObjectId();
  const missingOne = { ...split, sellerId: "", sellerName: "Unknown seller A" };
  const missingTwo = { ...split, sellerId: "   ", sellerName: "Unknown seller B" };

  await assert.rejects(
    ensureSellerPayoutAccounting(db, orderId, [missingOne, missingTwo], "GHS"),
    /DUPLICATE_SELLER_ID_IN_PAYOUT_SPLITS/
  );
  assert.equal((stores.get("seller_payouts") || []).length, 0);
  assert.equal((stores.get("seller_payout_events") || []).length, 0);
});

test("seller eligibility requires every allocation for that seller to be eligible", () => {
  const allocations = [
    { itemId: " item-1 ", sellerId: "seller-a", payoutStatus: "held_pending_delivery_confirmation" },
    { itemId: "item-2", sellerId: "seller-a", payoutStatus: "held_pending_delivery_confirmation" },
    { itemId: "item-3", sellerId: "seller-b", payoutStatus: "held_pending_delivery_confirmation" },
    { itemId: "item-4", sellerId: "seller-c", payoutStatus: "cancelled" }
  ];
  assert.deepEqual(
    getFullyEligibleSellerIdsAfterConfirmation(allocations, ["item-1", "item-3"]),
    ["seller-b"]
  );
  assert.deepEqual(
    getFullyEligibleSellerIdsAfterConfirmation(allocations, ["item-1", "item-2", "item-3"]),
    ["seller-a", "seller-b"]
  );
});

test("delivery eligibility updates a held payout once and writes one audit event", async () => {
  const { db, stores } = makeFakeDb();
  const orderId = new ObjectId();
  await ensureSellerPayoutAccounting(db, orderId, [split], "GHS");
  const now = new Date("2026-11-06T12:00:00.000Z");

  const first = await markSellerPayoutsEligibleForSettlement(db, orderId, ["seller-1"], now, undefined, "buyer_confirmation");
  const second = await markSellerPayoutsEligibleForSettlement(db, orderId, ["seller-1"], now, undefined, "buyer_confirmation");

  assert.deepEqual(first, { transitioned: 1, reconciled: true });
  assert.deepEqual(second, { transitioned: 0, reconciled: true });
  assert.equal(stores.get("seller_payouts").length, 1);
  assert.equal(stores.get("seller_payouts")[0].status, "eligible_pending_settlement");
  const events = stores.get("seller_payout_events");
  assert.equal(events.length, 2);
  assert.equal(events.filter((event) => event.eventType === "eligibility_recorded").length, 1);
  assert.equal(events.find((event) => event.eventType === "eligibility_recorded").source, "buyer_confirmation");
});

test("verified payment reversal holds eligible payout records and records one audit event", async () => {
  const { db, stores } = makeFakeDb();
  const orderId = new ObjectId();
  await ensureSellerPayoutAccounting(db, orderId, [split], "GHS");
  await markSellerPayoutsEligibleForSettlement(
    db, orderId, ["seller-1"], new Date("2026-11-06T12:00:00.000Z"), undefined, "timeout_fallback"
  );

  const first = await holdSellerPayoutsForManualReview(
    db, orderId, new Date("2026-11-06T12:05:00.000Z")
  );
  const retry = await holdSellerPayoutsForManualReview(
    db, orderId, new Date("2026-11-06T12:06:00.000Z")
  );
  const payout = stores.get("seller_payouts")[0];
  const events = stores.get("seller_payout_events");
  const reversalEvents = events.filter((event) => event.eventType === "reversal_hold_recorded");

  assert.deepEqual(first, { heldCount: 1, auditedCount: 1 });
  assert.deepEqual(retry, { heldCount: 0, auditedCount: 0 });
  assert.equal(payout.status, "held_pending_manual_review");
  assert.equal(payout.blockedReason, "verified_payment_reversal");
  assert.equal(payout.payoutEligibleAt, undefined);
  assert.equal(reversalEvents.length, 1);
  assert.equal(reversalEvents[0].previousPayoutStatus, "eligible_pending_settlement");
  assert.equal(reversalEvents[0].payoutStatus, "held_pending_manual_review");
  assert.equal(reversalEvents[0].source, "paystack_reversal_webhook");
});

test("reversal audit preserves a payout already marked transferred", async () => {
  const { db, stores } = makeFakeDb();
  const orderId = new ObjectId();
  await ensureSellerPayoutAccounting(db, orderId, [split], "GHS");
  const payout = stores.get("seller_payouts")[0];
  payout.status = "transferred";
  payout.paidAmount = payout.sellerNet;

  const result = await holdSellerPayoutsForManualReview(
    db, orderId, new Date("2026-11-06T12:10:00.000Z")
  );
  const event = stores.get("seller_payout_events").find((entry) => entry.eventType === "reversal_hold_recorded");

  assert.deepEqual(result, { heldCount: 0, auditedCount: 1 });
  assert.equal(payout.status, "transferred", "a verified reversal must not falsely erase a completed transfer");
  assert.equal(event?.previousPayoutStatus, "transferred");
  assert.equal(event?.payoutStatus, "transferred");
});

test("retry repairs an event write failure without duplicating payout accounting", async () => {
  const { db, stores } = makeFakeDb({ failFirstEventWrite: true });
  const orderId = new ObjectId();

  await assert.rejects(
    ensureSellerPayoutAccounting(db, orderId, [split], "GHS"),
    /SIMULATED_EVENT_WRITE_FAILURE/
  );
  assert.equal(stores.get("seller_payouts").length, 1);
  assert.equal(stores.get("seller_payout_events").length, 0);

  const retry = await ensureSellerPayoutAccounting(db, orderId, [split], "GHS");
  assert.deepEqual(retry, { records: 1, reconciled: true });
  assert.equal(stores.get("seller_payouts").length, 1);
  assert.equal(stores.get("seller_payout_events").length, 1);
  assert.equal(stores.get("seller_payouts")[0].status, "held_pending_delivery_confirmation");
});
