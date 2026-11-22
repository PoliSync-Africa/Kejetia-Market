import test from "node:test";
import assert from "node:assert/strict";
import { createHash, randomBytes } from "node:crypto";
import { MongoClient, ObjectId } from "mongodb";

const enabled = process.env.RUN_SHOPPING_JOURNEY_INTEGRATION === "true";
const baseUrl = process.env.SHOPPING_JOURNEY_TEST_BASE_URL || "http://127.0.0.1:3100";
const mockUrl = process.env.KEJETIA_TEST_PAYSTACK_MOCK_URL || "http://127.0.0.1:43117";
const uri = process.env.MONGODB_URI;
const dbName = process.env.MONGODB_DB || "";
const allowedDbName = "kejetia_shopping_journey_test";

function objectIdString(value) {
  if (typeof value === "string") return value;
  if (value && typeof value.$oid === "string") return value.$oid;
  return "";
}

async function jsonResponse(response) {
  const text = await response.text();
  try {
    return text ? JSON.parse(text) : {};
  } catch {
    return { unparsedBody: text.slice(0, 500) };
  }
}

async function mockMetrics() {
  const response = await fetch(new URL("/__test/metrics", mockUrl), { cache: "no-store" });
  assert.equal(response.status, 200, "synthetic payment metrics endpoint should be reachable");
  const payload = await jsonResponse(response);
  assert.equal(payload.status, true);
  return payload.metrics;
}

test("buyer can browse, add to cart, create an order, initialize synthetic Paystack checkout, and verify payment", {
  skip: !enabled ? "Set RUN_SHOPPING_JOURNEY_INTEGRATION=true to use the isolated shopping database and synthetic Paystack service." : false,
  timeout: 120_000,
}, async () => {
  assert.ok(uri, "isolated MONGODB_URI is required");
  assert.equal(dbName, allowedDbName, "refusing to use any database other than the disposable shopping-journey database");
  assert.ok(process.env.PAYSTACK_SECRET_KEY === "kejetia-e2e-not-a-real-secret",
    "the test must use its documented synthetic provider key, never a live credential");
  assert.equal(process.env.KEJETIA_TEST_PAYSTACK_MOCK_ENABLED, "true");
  assert.equal(new URL(mockUrl).hostname, "127.0.0.1", "the synthetic provider must bind to loopback only");

  let parsedMongoUrl;
  try {
    parsedMongoUrl = new URL(uri);
  } catch {
    throw new Error("MONGODB_URI must point to the isolated local MongoDB replica set.");
  }
  assert.ok(["127.0.0.1", "localhost", "[::1]"].includes(parsedMongoUrl.hostname),
    "refusing to run the shopping journey against a remote database");

  const client = new MongoClient(uri, { serverSelectionTimeoutMS: 8_000 });
  await client.connect();
  const db = client.db(dbName);
  const buyerId = new ObjectId();
  const sellerId = new ObjectId();
  const productId = new ObjectId();
  const now = new Date();
  const sessionToken = randomBytes(32).toString("base64url");
  const tokenHash = createHash("sha256").update(sessionToken).digest("hex");
  const sku = `E2E-${productId.toString().slice(-8).toUpperCase()}`;
  const email = `shopping-${buyerId.toString()}@example.test`;

  const requestApi = async (path, options = {}) => {
    const headers = new Headers(options.headers || {});
    // Production-mode CI exercises the same origin-verification middleware as
    // deployment. Supply only the isolated workflow secret, never a live value.
    if (process.env.ORIGIN_VERIFY_SECRET) {
      headers.set("x-kejetia-origin-verify", process.env.ORIGIN_VERIFY_SECRET);
    }
    if (options.auth !== false) headers.set("cookie", `kejetia_session=${sessionToken}`);
    if (options.body !== undefined) headers.set("content-type", "application/json");
    const response = await fetch(new URL(path, baseUrl), {
      method: options.method || "GET",
      headers,
      body: options.body === undefined ? undefined : JSON.stringify(options.body),
      cache: "no-store",
    });
    return { response, payload: await jsonResponse(response) };
  };

  try {
    await db.dropDatabase();

    await db.collection("users").insertMany([
      {
        _id: buyerId,
        role: "buyer",
        firstName: "Synthetic",
        surname: "Buyer",
        email,
        phone: "+233200000000",
        verified: true,
        disabledAt: null,
        createdAt: now,
        updatedAt: now,
      },
      {
        _id: sellerId,
        role: "seller",
        sellerStatus: "approved",
        businessVerified: true,
        firstName: "Synthetic",
        surname: "Seller",
        email: `seller-${sellerId.toString()}@example.test`,
        verified: true,
        disabledAt: null,
        createdAt: now,
        updatedAt: now,
      },
    ]);

    await db.collection("sessions").insertOne({
      tokenHash,
      userId: buyerId,
      createdAt: now,
      expiresAt: new Date(Date.now() + 10 * 60 * 1000),
    });

    await db.collection("seller_profiles").insertOne({
      userId: sellerId.toString(),
      status: "approved",
      businessType: "retail",
      storeName: "Synthetic E2E Seller",
      publishStoreName: true,
      vendorSubscription: {
        status: "active",
        currentPeriodEndAt: new Date(Date.now() + 30 * 24 * 60 * 60 * 1000)
      },
      createdAt: now,
      updatedAt: now,
    });

    await db.collection("products").insertOne({
      _id: productId,
      sellerId: sellerId.toString(),
      sellerName: "Synthetic E2E Seller",
      name: "Isolated Shopping Journey Product",
      slug: `isolated-shopping-journey-${productId.toString()}`,
      description: "Synthetic item used only by the isolated CI shopping-journey test.",
      category: "Fashion",
      brand: "Kejetia Test",
      sku,
      price: 100,
      currency: "GHS",
      stock: 5,
      status: "active",
      featured: true,
      images: [],
      image: "",
      sizes: [],
      colors: [],
      discountPercent: 0,
      rating: 4.8,
      reviews: 3,
      createdAt: now,
      updatedAt: now,
    });

    // A signed-in buyer must be rejected from cart/checkout if no session exists.
    const anonymousCart = await requestApi("/api/cart", { auth: false });
    assert.equal(anonymousCart.response.status, 401);

    // 1. Browse public catalogue and find the isolated synthetic product.
    const catalogue = await requestApi("/api/products?limit=60");
    assert.equal(catalogue.response.status, 200, JSON.stringify(catalogue.payload));
    const product = catalogue.payload.items?.find((item) => item.sku === sku);
    assert.ok(product, "approved seller's synthetic product should appear in public catalogue; response: " + JSON.stringify(catalogue.payload));
    assert.equal(Number(product.stock), 5);
    assert.equal(Number(product.price), 100);
    const publicProductId = objectIdString(product._id);
    assert.equal(publicProductId, productId.toString());

    // 2. Add two units to the persisted cart and verify the server-calculated total.
    const addToCart = await requestApi("/api/cart", {
      method: "POST",
      body: { productId: publicProductId, quantity: 2 },
    });
    assert.equal(addToCart.response.status, 200, JSON.stringify(addToCart.payload));
    assert.equal(addToCart.payload.ok, true);

    const cart = await requestApi("/api/cart");
    assert.equal(cart.response.status, 200, JSON.stringify(cart.payload));
    assert.equal(cart.payload.items.length, 1);
    assert.equal(cart.payload.items[0].quantity, 2);
    assert.equal(cart.payload.items[0].lineTotal, 200);
    assert.equal(cart.payload.total, 200);
    assert.equal(cart.payload.currency, "GHS");

    // 3. Create the order from the persisted cart; inventory reservation and cart
    // clearing are done by the application transaction against the isolated replica set.
    const createOrder = await requestApi("/api/orders", {
      method: "POST",
      body: {
        shipping: {
          fullName: "Synthetic Buyer",
          phone: "+233200000000",
          addressLine1: "1 Test Street",
          addressLine2: "",
          city: "Accra",
          region: "Greater Accra",
          country: "Ghana",
        },
      },
    });
    assert.equal(createOrder.response.status, 201, JSON.stringify(createOrder.payload));
    const createdOrder = createOrder.payload.order;
    const orderId = objectIdString(createdOrder?._id);
    assert.match(orderId, /^[a-f0-9]{24}$/i);
    assert.equal(createdOrder.status, "pending_payment");
    assert.equal(createdOrder.subtotal, 200);
    assert.equal(createdOrder.total, 220, "two items incur the configured GHS 20 standard shipping fee");
    assert.equal(createdOrder.currency, "GHS");
    assert.equal(createdOrder.items?.length, 1);
    assert.equal(createdOrder.items[0].quantity, 2);
    assert.equal(createdOrder.items[0].platformFeeBps, createdOrder.platformFeeBps);

    const expectedFee = Math.round((200 * Number(createdOrder.platformFeeBps) / 10000) * 100) / 100;
    assert.equal(createdOrder.platformFee, expectedFee, "commission snapshot and order-level fee must agree");

    const cartAfterOrder = await requestApi("/api/cart");
    assert.equal(cartAfterOrder.response.status, 200);
    assert.equal(cartAfterOrder.payload.items.length, 0, "cart is cleared once the order is created");

    const reservedProduct = await db.collection("products").findOne({ _id: productId });
    assert.equal(reservedProduct?.stock, 3, "exactly two units must be reserved");

    const beforePayment = await requestApi(`/api/orders/${orderId}/summary`);
    assert.equal(beforePayment.response.status, 200);
    assert.equal(beforePayment.payload.paid, false);
    assert.equal(beforePayment.payload.status, "pending_payment");
    assert.equal(beforePayment.payload.total, 220);

    // 4. Initialize a fake Paystack checkout. The local mock accepts no real
    // payment credentials and cannot reach the public network.
    const initialize = await requestApi("/api/payments/paystack/initialize", {
      method: "POST",
      body: { orderId },
    });
    assert.equal(initialize.response.status, 200, JSON.stringify(initialize.payload));
    assert.equal(initialize.payload.provider, "paystack");
    assert.match(initialize.payload.reference, /^KMPS-/);
    assert.equal(new URL(initialize.payload.authorizationUrl).hostname, "checkout.paystack.com");
    const reference = initialize.payload.reference;

    // A repeated click resumes the same provider session instead of initializing a
    // second charge. A wrong order/reference pair must fail before provider lookup.
    const resumed = await requestApi("/api/payments/paystack/initialize", {
      method: "POST",
      body: { orderId },
    });
    assert.equal(resumed.response.status, 200);
    assert.equal(resumed.payload.reference, reference);
    assert.equal(resumed.payload.resumed, true);
    const wrongReference = await requestApi("/api/payments/paystack/verify", {
      method: "POST",
      body: { orderId, reference: "not-the-order-reference" },
    });
    assert.equal(wrongReference.response.status, 409);

    const metricsBeforeVerify = await mockMetrics();
    assert.equal(metricsBeforeVerify.initializeRequests, 1, "repeated initialization must reuse one synthetic transaction");
    assert.equal(metricsBeforeVerify.verifyRequests, 0, "a mismatched reference must be rejected before contacting the provider");

    // 5. Verify the synthetic provider transaction and read the resulting order
    // through the normal buyer API, not by directly marking the order paid in MongoDB.
    const verification = await requestApi("/api/payments/paystack/verify", {
      method: "POST",
      body: { orderId, reference },
    });
    assert.equal(verification.response.status, 200, JSON.stringify(verification.payload));
    assert.equal(verification.payload.paid, true);
    assert.equal(verification.payload.status, "paid");
    assert.equal(verification.payload.orderId, orderId);

    const orderHistory = await requestApi("/api/orders?page=1&pageSize=10");
    assert.equal(orderHistory.response.status, 200);
    const historyOrder = orderHistory.payload.items?.find((item) => objectIdString(item._id) === orderId);
    assert.ok(historyOrder, "paid order should appear in buyer order history");
    assert.equal(historyOrder.status, "paid");
    assert.equal(historyOrder.payment.status, "paid");
    assert.equal(historyOrder.payment.reference, reference);

    const paidSummary = await requestApi(`/api/orders/${orderId}/summary`);
    assert.equal(paidSummary.response.status, 200);
    assert.equal(paidSummary.payload.paid, true);
    assert.equal(paidSummary.payload.status, "paid");
    assert.equal(paidSummary.payload.total, 220);
    assert.equal(paidSummary.payload.platformFeeBps, createdOrder.platformFeeBps);

    // Repeated verification is idempotent: it must not create duplicate sale
    // ledger or seller payout records or reserve stock again.
    const repeatedVerification = await requestApi("/api/payments/paystack/verify", {
      method: "POST",
      body: { orderId, reference },
    });
    assert.equal(repeatedVerification.response.status, 200);
    assert.equal(repeatedVerification.payload.paid, true);

    const persistedOrder = await db.collection("orders").findOne({ _id: new ObjectId(orderId), buyerId });
    assert.equal(persistedOrder?.status, "paid");
    assert.equal(persistedOrder?.payment?.status, "paid");
    assert.equal(persistedOrder?.financial?.ledgerStatus, "recorded");
    assert.equal(persistedOrder?.financial?.sellerPayoutStatus, "held_pending_delivery_confirmation");
    assert.equal(await db.collection("financial_ledger").countDocuments({ orderId: new ObjectId(orderId), type: "sale" }), 1);
    assert.equal(await db.collection("seller_payouts").countDocuments({ orderId: new ObjectId(orderId) }), 1);
    assert.equal((await db.collection("products").findOne({ _id: productId }))?.stock, 3);

    const metricsAfterVerify = await mockMetrics();
    assert.equal(metricsAfterVerify.initializeRequests, 1);
    assert.equal(metricsAfterVerify.verifyRequests, 2);
    assert.equal(metricsAfterVerify.transactionCount, 1);
  } finally {
    await db.dropDatabase().catch(() => {});
    await client.close();
  }
});
