import test from "node:test";
import assert from "node:assert/strict";
import { createHash, randomBytes } from "node:crypto";
import { MongoClient, ObjectId } from "mongodb";

const enabled = process.env.RUN_SHOPPING_JOURNEY_INTEGRATION === "true";
const baseUrl = process.env.SHOPPING_JOURNEY_TEST_BASE_URL || "http://127.0.0.1:3100";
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
  try { return text ? JSON.parse(text) : {}; }
  catch { return { unparsedBody: text.slice(0, 500) }; }
}

test("open marketplace allows browsing and saved items but rejects new platform orders and payments", {
  skip: !enabled ? "Set RUN_SHOPPING_JOURNEY_INTEGRATION=true to use the isolated shopping database." : false,
  timeout: 120_000,
}, async () => {
  assert.ok(uri, "isolated MONGODB_URI is required");
  assert.equal(dbName, allowedDbName, "refusing to use any database other than the disposable shopping-journey database");

  let parsedMongoUrl;
  try { parsedMongoUrl = new URL(uri); }
  catch { throw new Error("MONGODB_URI must point to the isolated local MongoDB replica set."); }
  assert.ok(["127.0.0.1", "localhost", "[::1]"].includes(parsedMongoUrl.hostname),
    "refusing to run the shopping journey against a remote database");

  const client = new MongoClient(uri, { serverSelectionTimeoutMS: 8_000 });
  await client.connect();
  const db = client.db(dbName);
  const buyerId = new ObjectId();
  const sellerId = new ObjectId();
  const productId = new ObjectId();
  const historicalOrderId = new ObjectId();
  const now = new Date();
  const sessionToken = randomBytes(32).toString("base64url");
  const tokenHash = createHash("sha256").update(sessionToken).digest("hex");
  const sku = `OPEN-MARKET-${productId.toString().slice(-8).toUpperCase()}`;
  const email = `open-market-${buyerId.toString()}@example.test`;

  const requestApi = async (path, options = {}) => {
    const headers = new Headers(options.headers || {});
    if (process.env.ORIGIN_VERIFY_SECRET) headers.set("x-kejetia-origin-verify", process.env.ORIGIN_VERIFY_SECRET);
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
        _id: buyerId, role: "buyer", firstName: "Synthetic", surname: "Buyer", email,
        phone: "+233200000000", verified: true, disabledAt: null, createdAt: now, updatedAt: now,
      },
      {
        _id: sellerId, role: "seller", sellerStatus: "approved", businessVerified: true,
        firstName: "Synthetic", surname: "Seller", email: `seller-${sellerId.toString()}@example.test`,
        verified: true, disabledAt: null, createdAt: now, updatedAt: now,
      },
    ]);
    await db.collection("sessions").insertOne({
      tokenHash, userId: buyerId, createdAt: now, expiresAt: new Date(Date.now() + 10 * 60 * 1000),
    });
    await db.collection("seller_profiles").insertOne({
      userId: sellerId.toString(), status: "approved", businessType: "retail",
      storeName: "Synthetic Open Marketplace Seller", publishStoreName: true,
      phone: "+233200000000", whatsappPhone: "+233200000000",
      vendorSubscription: { status: "active", currentPeriodEndAt: new Date(Date.now() + 30 * 24 * 60 * 60 * 1000) },
      createdAt: now, updatedAt: now,
    });
    await db.collection("products").insertOne({
      _id: productId, sellerId: sellerId.toString(), sellerName: "Synthetic Open Marketplace Seller",
      name: "Open Marketplace Synthetic Product", slug: `open-market-${productId.toString()}`,
      description: "Synthetic item used only by the isolated CI test.", category: "Fashion",
      brand: "Kejetia Test", sku, price: 100, currency: "GHS", stock: 5, status: "active",
      featured: true, images: [], image: "", sizes: [], colors: [], discountPercent: 0,
      rating: 4.8, reviews: 3, createdAt: now, updatedAt: now,
    });

    // A historical transaction remains readable and is not rewritten by cutover.
    await db.collection("orders").insertOne({
      _id: historicalOrderId, buyerId, items: [{ productId, name: "Historical product", quantity: 1, image: "", unitPrice: 50, sellerName: "Historical seller" }],
      subtotal: 50, platformFee: 1.85, deliveryFee: 0, total: 50, currency: "GHS",
      status: "paid", payment: { status: "paid", provider: "paystack", reference: "HISTORICAL-REFERENCE" },
      createdAt: new Date(now.getTime() - 60_000), updatedAt: now,
    });

    const anonymousCart = await requestApi("/api/cart", { auth: false });
    assert.equal(anonymousCart.response.status, 401);

    const catalogue = await requestApi("/api/products?limit=60");
    assert.equal(catalogue.response.status, 200, JSON.stringify(catalogue.payload));
    const product = catalogue.payload.items?.find(item => objectIdString(item._id) === productId.toString());
    assert.ok(product, "eligible synthetic seller product should appear in the catalogue");
    assert.equal(product.sku, undefined, "seller SKU must remain private in public catalogue responses");
    assert.equal(Number(product.stock), 5);
    assert.equal(objectIdString(product._id), productId.toString());

    // Preserve a legacy saved-item record to verify the cutover does not erase it.
    await db.collection("carts").insertOne({
      userId: buyerId,
      items: [{ productId, quantity: 2 }],
      createdAt: now,
      updatedAt: now,
    });

    const addToCart = await requestApi("/api/cart", {
      method: "POST", body: { productId: productId.toString(), quantity: 2 },
    });
    assert.equal(addToCart.response.status, 410, JSON.stringify(addToCart.payload));
    assert.match(addToCart.payload.error, /contact sellers directly/i);

    const cart = await requestApi("/api/cart");
    assert.equal(cart.response.status, 200, JSON.stringify(cart.payload));
    assert.equal(cart.payload.items.length, 1);
    assert.equal(cart.payload.items[0].quantity, 2);
    assert.equal(cart.payload.items[0].lineTotal, 200);

    const createOrder = await requestApi("/api/orders", {
      method: "POST",
      body: { shipping: {
        fullName: "Synthetic Buyer", phone: "+233200000000", addressLine1: "1 Test Street",
        addressLine2: "", city: "Accra", region: "Greater Accra", country: "Ghana",
      } },
    });
    assert.equal(createOrder.response.status, 410, JSON.stringify(createOrder.payload));
    assert.match(createOrder.payload.error, /Contact the seller directly/i);

    const initializePayment = await requestApi("/api/payments/paystack/initialize", {
      method: "POST", body: { orderId: historicalOrderId.toString() },
    });
    assert.equal(initializePayment.response.status, 410, JSON.stringify(initializePayment.payload));

    const cartAfterRejectedOrder = await requestApi("/api/cart");
    assert.equal(cartAfterRejectedOrder.response.status, 200);
    assert.equal(cartAfterRejectedOrder.payload.items.length, 1, "rejected checkout must not clear saved items");
    assert.equal(cartAfterRejectedOrder.payload.items[0].quantity, 2);
    assert.equal((await db.collection("products").findOne({ _id: productId }))?.stock, 5,
      "direct-sale intent must not reserve marketplace stock");

    const history = await requestApi("/api/orders?page=1&pageSize=10");
    assert.equal(history.response.status, 200, JSON.stringify(history.payload));
    const historical = history.payload.items?.find(item => objectIdString(item._id) === historicalOrderId.toString());
    assert.ok(historical, "existing order remains in order history");
    assert.equal(historical.status, "paid");
    assert.equal(historical.payment.status, "paid");
    assert.equal(historical.payment.reference, "HISTORICAL-REFERENCE");

    const unchangedHistorical = await db.collection("orders").findOne({ _id: historicalOrderId, buyerId });
    assert.equal(unchangedHistorical?.payment?.reference, "HISTORICAL-REFERENCE");
    assert.equal(unchangedHistorical?.status, "paid");
  } finally {
    await db.dropDatabase().catch(() => {});
    await client.close();
  }
});
