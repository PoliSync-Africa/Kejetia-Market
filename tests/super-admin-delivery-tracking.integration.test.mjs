import test from "node:test";
import assert from "node:assert/strict";
import { createHash, randomBytes } from "node:crypto";
import { MongoClient, ObjectId } from "mongodb";

const enabled = process.env.RUN_DELIVERY_TRACKING_INTEGRATION === "true";
const baseUrl = process.env.DELIVERY_TRACKING_TEST_BASE_URL || "http://127.0.0.1:3000";
const uri = process.env.MONGODB_URI;
const dbName = process.env.MONGODB_DB || "";
const originSecret = process.env.ORIGIN_VERIFY_SECRET;

function hashToken(token) {
  return createHash("sha256").update(token).digest("hex");
}

async function responsePayload(response) {
  const body = await response.text();
  try {
    return body ? JSON.parse(body) : {};
  } catch {
    return { unparsedBody: body.slice(0, 500) };
  }
}

test("Super Admin delivery tracking API enforces recent MFA and returns correctly filtered synthetic records", {
  skip: !enabled
    ? "Set RUN_DELIVERY_TRACKING_INTEGRATION=true to run against the isolated delivery API database."
    : false,
  timeout: 90_000,
}, async () => {
  assert.ok(uri, "isolated MONGODB_URI is required");
  assert.ok(originSecret && originSecret.length >= 32, "test-only origin verification secret is required");
  assert.equal(dbName, "kejetia_delivery_api_test",
    "refusing to run outside the disposable delivery API integration database");

  const parsedMongoUri = new URL(uri);
  assert.equal(parsedMongoUri.protocol, "mongodb:", "integration tests must use the local MongoDB replica set");
  assert.ok(["127.0.0.1", "localhost", "[::1]"].includes(parsedMongoUri.hostname),
    "refusing to run against a remote database");
  assert.equal(new URL(baseUrl).hostname, "127.0.0.1",
    "the application under test must be bound to loopback");

  const client = new MongoClient(uri, { serverSelectionTimeoutMS: 8_000 });
  await client.connect();

  const db = client.db(dbName);
  const orders = db.collection("orders");
  const sessions = db.collection("super_admin_sessions");
  const accounts = db.collection("super_admin_accounts");
  const keys = ["pending", "transit", "delivered", "unrecorded", "disputed", "unpaid", "terminal", "multiSeller"];
  const ids = Object.fromEntries(keys.map((key) => [key, new ObjectId()]));
  const validToken = randomBytes(32).toString("base64url");
  const staleMfaToken = randomBytes(32).toString("base64url");
  const tokenHashes = [hashToken(validToken), hashToken(staleMfaToken)];
  const now = new Date();

  const requestApi = async (params = {}, token = null) => {
    const url = new URL("/api/super-admin/delivery-tracking", baseUrl);
    for (const [key, value] of Object.entries(params)) {
      if (value !== undefined && value !== null) url.searchParams.set(key, String(value));
    }
    const headers = { "x-kejetia-origin-verify": originSecret };
    if (token) headers.cookie = `kejetia_super_admin_session=${token}`;
    const response = await fetch(url, { headers, cache: "no-store" });
    return { response, payload: await responsePayload(response) };
  };

  const makeItem = (sellerId, sellerName, name) => ({ sellerId, sellerName, name, quantity: 1 });
  const makeOrder = (key, options = {}) => {
    const {
      status = "processing",
      paymentStatus = "paid",
      reference = `TEST-REF-${key.toUpperCase()}`,
      deliveryTracking,
      sellerDeliveryTracking,
      deliveryHistory,
      dispute,
      items = [makeItem(`synthetic-${key}`, `Synthetic ${key} Seller`, `Synthetic ${key} package`)],
      offsetMinutes = keys.indexOf(key),
    } = options;
    const changedAt = new Date(now.getTime() - offsetMinutes * 60_000);
    return {
      _id: ids[key],
      status,
      createdAt: changedAt,
      updatedAt: changedAt,
      total: 125,
      currency: "GHS",
      payment: { status: paymentStatus, reference },
      items,
      shipping: {
        fullName: `Synthetic Buyer ${key}`,
        phone: "+233200000001",
        addressLine1: "Synthetic delivery address",
        city: "Kumasi",
        region: "Ashanti",
        country: "Ghana",
      },
      ...(deliveryTracking ? { deliveryTracking } : {}),
      ...(sellerDeliveryTracking ? { sellerDeliveryTracking } : {}),
      ...(deliveryHistory ? { deliveryHistory } : {}),
      ...(dispute ? { dispute } : {}),
    };
  };

  const tracking = (status, extra = {}) => ({
    status,
    senderName: "Synthetic Test Driver",
    senderPhone: "+233200000002",
    vehicle: "TEST-VAN",
    deliveryTime: "10:30",
    from: "Synthetic warehouse",
    to: "Synthetic buyer",
    note: "Synthetic integration fixture",
    updatedAt: now,
    updatedBy: "synthetic-super-admin-test",
    ...extra,
  });

  const historyEvent = (sellerId, status, createdAt, extra = {}) => ({
    event: status,
    status,
    sellerId,
    sellerName: `Synthetic ${sellerId} Seller`,
    senderName: "Synthetic Test Driver",
    senderPhone: "+233200000003",
    vehicle: "TEST-HISTORY-VAN",
    from: "Synthetic warehouse",
    to: "Synthetic buyer",
    note: "Synthetic integration history",
    updatedBy: "synthetic-super-admin-test",
    createdAt,
    ...extra,
  });

  const multiA = "synthetic-multi-a";
  const multiB = "synthetic-multi-b";
  const multiHistory = Array.from({ length: 45 }, (_, index) => historyEvent(
    index % 2 === 0 ? multiA : multiB,
    index === 44 ? "driver_note" : "tracking_update",
    new Date(now.getTime() - (44 - index) * 1_000),
    {
      senderName: index === 44 ? "Synthetic Multi Seller Driver" : "Synthetic History Driver",
      vehicle: `TEST-MULTI-${index}`,
      note: `Synthetic history event ${index}`,
    },
  ));

  try {
    // The CI job sets this database name explicitly. Never reuse production or a remote database.
    await db.dropDatabase();

    await accounts.insertOne({
      _id: "primary",
      status: "active",
      mfaEnabled: true,
      firstName: "Synthetic",
      surname: "Integration Admin",
      email: "synthetic-super-admin@example.test",
    });

    await sessions.insertMany([
      {
        tokenHash: hashToken(validToken),
        accountId: "primary",
        createdAt: now,
        lastSeenAt: now,
        mfaVerifiedAt: now,
        expiresAt: new Date(now.getTime() + 60 * 60 * 1000),
      },
      {
        tokenHash: hashToken(staleMfaToken),
        accountId: "primary",
        createdAt: now,
        lastSeenAt: now,
        mfaVerifiedAt: new Date(now.getTime() - 11 * 60 * 1000),
        expiresAt: new Date(now.getTime() + 60 * 60 * 1000),
      },
    ]);

    await orders.insertMany([
      makeOrder("pending", {
        reference: "TEST-REF-PENDING",
        deliveryTracking: tracking("pending_delivery", { note: "Awaiting pickup" }),
      }),
      makeOrder("transit", {
        reference: "TEST-REF-TRANSIT-SEARCH",
        sellerDeliveryTracking: {
          "synthetic-transit": tracking("handed_to_driver", {
            senderName: "Synthetic Driver North",
            vehicle: "TEST-VAN-1",
            note: "Fragile parcel exception",
          }),
        },
        deliveryHistory: [
          historyEvent("synthetic-transit", "handed_to_driver", now, {
            senderName: "Synthetic Driver North",
            vehicle: "TEST-VAN-1",
            note: "Fragile parcel exception",
          }),
        ],
      }),
      makeOrder("delivered", {
        status: "delivered",
        sellerDeliveryTracking: {
          "synthetic-delivered": tracking("delivered", { note: "Synthetic delivery confirmed" }),
        },
        deliveryHistory: [
          historyEvent("synthetic-delivered", "delivered", now, { note: "Synthetic delivery confirmed" }),
        ],
      }),
      makeOrder("unrecorded"),
      makeOrder("disputed", {
        deliveryTracking: tracking("pending_delivery"),
        dispute: { status: "open", reason: "Synthetic delivery dispute" },
      }),
      makeOrder("unpaid", {
        paymentStatus: "pending",
        sellerDeliveryTracking: {
          "synthetic-unpaid": tracking("handed_to_driver"),
        },
      }),
      makeOrder("terminal", {
        status: "cancelled",
        sellerDeliveryTracking: {
          "synthetic-terminal": tracking("delivered"),
        },
      }),
      makeOrder("multiSeller", {
        items: [
          makeItem(multiA, "Synthetic Multi Seller A", "Synthetic item A"),
          makeItem(multiB, "Synthetic Multi Seller B", "Synthetic item B"),
        ],
        sellerDeliveryTracking: {
          [multiA]: tracking("handed_to_driver", { senderName: "Synthetic Multi Seller Driver", vehicle: "TEST-MULTI-A" }),
          [multiB]: tracking("pending_delivery", { senderName: "Synthetic Multi Seller Driver", vehicle: "TEST-MULTI-B" }),
        },
        deliveryHistory: multiHistory,
      }),
    ]);

    const anonymous = await requestApi();
    assert.equal(anonymous.response.status, 403, "requests without a Super Admin session must be rejected");
    assert.equal(anonymous.response.headers.get("cache-control"), "no-store");

    const staleMfa = await requestApi({}, staleMfaToken);
    assert.equal(staleMfa.response.status, 403, "a session with stale MFA verification must be rejected");

    const paged = await requestApi({ page: 1, pageSize: 2 }, validToken);
    assert.equal(paged.response.status, 200, JSON.stringify(paged.payload));
    assert.equal(paged.response.headers.get("cache-control"), "no-store");
    assert.equal(paged.payload.items.length, 2);
    assert.equal(paged.payload.pagination.totalItems, 8);
    assert.equal(paged.payload.pagination.totalPages, 4);
    assert.equal(paged.payload.pagination.hasPreviousPage, false);
    assert.equal(paged.payload.pagination.hasNextPage, true);

    const secondPage = await requestApi({ page: 2, pageSize: 2 }, validToken);
    assert.equal(secondPage.response.status, 200);
    assert.equal(secondPage.payload.items.length, 2);
    assert.equal(
      new Set([...paged.payload.items, ...secondPage.payload.items].map((item) => item.id)).size,
      4,
      "separate pages must not repeat an order",
    );

    const all = await requestApi({ page: 1, pageSize: 50 }, validToken);
    assert.equal(all.response.status, 200);
    assert.equal(all.payload.items.length, 8);
    assert.deepEqual(all.payload.counts, {
      all: 8,
      pendingDelivery: 3,
      inTransit: 3,
      delivered: 2,
      notRecorded: 1,
      needsReview: 3,
    });

    const byId = Object.fromEntries(all.payload.items.map((item) => [item.id, item]));
    const multiOrder = byId[ids.multiSeller.toString()];
    assert.equal(multiOrder.deliveryStatus, "partially_fulfilled");
    assert.deepEqual(
      multiOrder.sellers.map((seller) => seller.status).sort(),
      ["handed_to_driver", "pending_delivery"],
    );
    assert.equal(multiOrder.history.length, 40, "the endpoint must cap each order timeline at 40 events");
    assert.equal(multiOrder.history[0].note, "Synthetic history event 44",
      "events must be returned newest first");
    assert.equal(multiOrder.buyer.country, "Ghana");

    assert.equal(byId[ids.unrecorded.toString()].flags.hasTracking, false);
    assert.equal(byId[ids.disputed.toString()].flags.hasDispute, true);
    assert.equal(byId[ids.disputed.toString()].flags.needsReview, true);
    assert.equal(byId[ids.unpaid.toString()].flags.deliveryOnUnpaidOrder, true);
    assert.equal(byId[ids.unpaid.toString()].flags.needsReview, true);
    assert.equal(byId[ids.terminal.toString()].flags.terminalWithDeliveryActivity, true);
    assert.equal(byId[ids.terminal.toString()].flags.needsReview, true);

    const pending = await requestApi({ status: "pending_delivery", pageSize: 50 }, validToken);
    assert.equal(pending.response.status, 200);
    assert.deepEqual(
      pending.payload.items.map((item) => item.id).sort(),
      [ids.pending.toString(), ids.disputed.toString(), ids.multiSeller.toString()].sort(),
    );

    const inTransit = await requestApi({ status: "in_transit", pageSize: 50 }, validToken);
    assert.equal(inTransit.response.status, 200);
    assert.deepEqual(
      inTransit.payload.items.map((item) => item.id).sort(),
      [ids.transit.toString(), ids.unpaid.toString(), ids.multiSeller.toString()].sort(),
    );

    const delivered = await requestApi({ status: "delivered", pageSize: 50 }, validToken);
    assert.equal(delivered.response.status, 200);
    assert.deepEqual(
      delivered.payload.items.map((item) => item.id).sort(),
      [ids.delivered.toString(), ids.terminal.toString()].sort(),
    );

    const notRecorded = await requestApi({ status: "not_recorded", pageSize: 50 }, validToken);
    assert.equal(notRecorded.response.status, 200);
    assert.deepEqual(notRecorded.payload.items.map((item) => item.id), [ids.unrecorded.toString()]);

    const needsReview = await requestApi({ status: "needs_review", pageSize: 50 }, validToken);
    assert.equal(needsReview.response.status, 200);
    assert.deepEqual(
      needsReview.payload.items.map((item) => item.id).sort(),
      [ids.disputed.toString(), ids.unpaid.toString(), ids.terminal.toString()].sort(),
    );

    const byPaymentReference = await requestApi({ q: "TEST-REF-TRANSIT-SEARCH", pageSize: 50 }, validToken);
    assert.equal(byPaymentReference.response.status, 200);
    assert.deepEqual(byPaymentReference.payload.items.map((item) => item.id), [ids.transit.toString()]);

    const byHistoryNote = await requestApi({ q: "Fragile parcel exception", pageSize: 50 }, validToken);
    assert.equal(byHistoryNote.response.status, 200);
    assert.deepEqual(byHistoryNote.payload.items.map((item) => item.id), [ids.transit.toString()]);

    const bySellerHistory = await requestApi({ q: "Synthetic Multi Seller Driver", pageSize: 50 }, validToken);
    assert.equal(bySellerHistory.response.status, 200);
    assert.deepEqual(bySellerHistory.payload.items.map((item) => item.id), [ids.multiSeller.toString()]);

    const invalidStatus = await requestApi({ status: "invented-status" }, validToken);
    assert.equal(invalidStatus.response.status, 400);
    assert.match(invalidStatus.payload.error, /Invalid delivery status filter/);

    const invalidPage = await requestApi({ page: 0 }, validToken);
    assert.equal(invalidPage.response.status, 400);
    assert.equal(invalidPage.response.headers.get("cache-control"), "no-store");
    assert.match(invalidPage.payload.error, /Invalid pagination/);

    const excessivePageSize = await requestApi({ pageSize: 51 }, validToken);
    assert.equal(excessivePageSize.response.status, 400);
    assert.match(excessivePageSize.payload.error, /Invalid pagination/);
  } finally {
    await orders.deleteMany({ _id: { $in: Object.values(ids) } }).catch(() => {});
    await sessions.deleteMany({ tokenHash: { $in: tokenHashes } }).catch(() => {});
    await accounts.deleteOne({ _id: "primary" }).catch(() => {});
    await client.close();
  }
});
