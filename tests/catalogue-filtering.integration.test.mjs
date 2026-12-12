import test from "node:test";
import assert from "node:assert/strict";
import { MongoClient, ObjectId } from "mongodb";

const enabled = process.env.RUN_CATALOGUE_INTEGRATION === "true";
const baseUrl = process.env.CATALOGUE_TEST_BASE_URL || process.env.DELIVERY_TEST_BASE_URL || "http://127.0.0.1:3000";
const uri = process.env.MONGODB_URI;
const dbName = process.env.MONGODB_DB || "kejetia_market";
const originSecret = process.env.ORIGIN_VERIFY_SECRET;
const originHeaders = { "x-kejetia-origin-verify": originSecret || "" };

test("catalogue filters effective prices before pagination and respects seller privacy", {
  skip: !enabled ? "Set RUN_CATALOGUE_INTEGRATION=true to run against an isolated test database." : false,
  timeout: 60_000
}, async () => {
  assert.ok(uri, "isolated MONGODB_URI is required");
  assert.ok(originSecret && originSecret.length >= 32, "test-only ORIGIN_VERIFY_SECRET is required");
  assert.equal(dbName, "kejetia_delivery_api_test", "tests must use the designated disposable integration database");
  let mongoUrl;
  try { mongoUrl = new URL(uri); } catch { throw new Error("MONGODB_URI must point to local isolated MongoDB."); }
  assert.ok(["127.0.0.1", "localhost", "[::1]"].includes(mongoUrl.hostname),
    "refusing to connect to a remote MongoDB host from catalogue integration tests");

  const client = new MongoClient(uri, { serverSelectionTimeoutMS: 8_000 });
  await client.connect();
  const db = client.db(dbName);
  const sellers = [
    { id: new ObjectId(), businessType: "retail", storeName: "Acme Public Store", publishStoreName: true, status: "approved" },
    { id: new ObjectId(), businessType: "wholesale", storeName: "Hidden Wholesale", publishStoreName: false, status: "approved" },
    { id: new ObjectId(), businessType: "retail", storeName: "Pending Outlet", publishStoreName: true, status: "pending" }
  ];
  const now = Date.now();
  const productIds = {
    acmeRegular: new ObjectId(),
    acmePromo: new ObjectId(),
    globexSoldOut: new ObjectId(),
    unknownStock: new ObjectId(),
    pendingSeller: new ObjectId()
  };

  const makeProduct = (overrides) => ({
    status: "active",
    featured: false,
    currency: "GHS",
    reviews: 0,
    rating: 0,
    stock: 5,
    images: [],
    image: "",
    sizes: [],
    colors: [],
    discountPercent: 0,
    createdAt: new Date(now),
    updatedAt: new Date(now),
    ...overrides
  });

  async function getProducts(params = "") {
    const response = await fetch(`${baseUrl}/api/products${params ? `?${params}` : ""}`, {
      headers: originHeaders,
      cache: "no-store"
    });
    const payload = await response.json().catch(() => ({}));
    return { response, payload };
  }

  try {
    await db.dropDatabase();
    await db.collection("users").insertMany(sellers.map((seller) => ({
      _id: seller.id,
      role: "seller",
      sellerStatus: seller.status,
      businessVerified: seller.status === "approved"
    })));
    await db.collection("seller_profiles").insertMany(sellers.map((seller) => ({
      userId: seller.id.toString(),
      businessType: seller.businessType,
      storeName: seller.storeName,
      publishStoreName: seller.publishStoreName,
      status: seller.status,
      ...(seller.status === "approved" ? {
        vendorSubscription: {
          status: "active",
          currentPeriodEndAt: new Date(now + 30 * 24 * 60 * 60 * 1000)
        }
      } : {})
    })));
    const acmeUnknownStock = makeProduct({
      _id: productIds.unknownStock,
      sellerId: sellers[0].id.toString(),
      name: "Legacy Product Without Stock Count",
      description: "A legacy listing with no recorded inventory count",
      category: "Fashion",
      price: 30,
      brand: "Acme",
      sku: "ACME-UNKNOWN",
      createdAt: new Date(now - 1_500)
    });
    delete acmeUnknownStock.stock;

    await db.collection("products").insertMany([
      acmeUnknownStock,
      makeProduct({
        _id: productIds.acmeRegular,
        sellerId: sellers[0].id.toString(),
        name: "Classic Acme Tee",
        description: "Cotton everyday tee",
        category: "Fashion",
        price: 100,
        brand: "Acme",
        sku: "ACME-100",
        rating: 4.4,
        reviews: 12,
        stock: 5,
        createdAt: new Date(now - 1_000)
      }),
      makeProduct({
        _id: productIds.acmePromo,
        sellerId: sellers[0].id.toString(),
        name: "Acme Flash Sale Jacket",
        description: "Lightweight outdoor jacket",
        category: "Fashion",
        price: 200,
        brand: "Acme",
        sku: "ACME-200",
        rating: 4.8,
        reviews: 4,
        stock: 4,
        discountPercent: 0,
        promotion: {
          type: "flash_sale",
          status: "active",
          startsAt: new Date(now - 60_000),
          endsAt: new Date(now + 60 * 60_000),
          discountPrice: 75
        },
        createdAt: new Date(now - 2_000)
      }),
      makeProduct({
        _id: productIds.globexSoldOut,
        sellerId: sellers[1].id.toString(),
        name: "Globex Desk Chair",
        description: "Comfortable ergonomic chair",
        category: "Home & Living",
        price: 50,
        brand: "Globex",
        sku: "GX-050",
        rating: 3.5,
        reviews: 2,
        stock: 0,
        createdAt: new Date(now - 3_000)
      }),
      makeProduct({
        _id: productIds.pendingSeller,
        sellerId: sellers[2].id.toString(),
        name: "Pending Seller Lamp",
        description: "Desk lamp listing should not be public",
        category: "Home & Living",
        price: 40,
        brand: "Hidden Brand",
        sku: "PENDING-040",
        rating: 5,
        reviews: 100,
        stock: 10,
        createdAt: new Date(now - 4_000)
      })
    ]);

    const firstPage = await getProducts("limit=1&sort=featured");
    assert.equal(firstPage.response.status, 200);
    assert.equal(firstPage.payload.items.length, 1);
    assert.equal(firstPage.payload.pagination.total, 4, "pending seller products must not be counted publicly; unknown-stock legacy items remain visible without claiming availability");
    assert.equal(firstPage.payload.pagination.hasMore, true);
    assert.ok(firstPage.payload.brands.includes("Acme"));
    assert.ok(firstPage.payload.brands.includes("Globex"));

    const secondPage = await getProducts("limit=1&offset=1&sort=featured");
    assert.equal(secondPage.response.status, 200);
    assert.equal(secondPage.payload.items.length, 1);
    assert.notEqual(secondPage.payload.items[0]._id, firstPage.payload.items[0]._id);
    assert.equal(secondPage.payload.brands, undefined, "brand facet is only required on the first page");

    const effectivePriceFilter = await getProducts("brand=Acme&minPrice=80&sort=price-low");
    assert.equal(effectivePriceFilter.response.status, 200);
    assert.equal(effectivePriceFilter.payload.pagination.total, 1,
      "the promo jacket's effective price of GHS 75 must not pass a GHS 80 minimum");
    assert.equal(effectivePriceFilter.payload.items[0].sku, undefined,
      "Seller SKU must remain private in public catalogue responses");
    assert.equal(effectivePriceFilter.payload.items[0].sellerBusinessType, "retail");
    assert.equal(effectivePriceFilter.payload.items[0].sellerStoreName, "Acme Public Store");

    const activeDeals = await getProducts("dealsOnly=true&sort=price-low");
    assert.equal(activeDeals.response.status, 200);
    assert.equal(activeDeals.payload.pagination.total, 1, `Unexpected deals filter response: ${JSON.stringify(activeDeals.payload)}`);
    assert.equal(activeDeals.payload.items[0].sku, undefined, "Seller SKU must remain private in public catalogue responses");
    assert.equal(activeDeals.payload.items[0].price, 75);
    assert.equal(activeDeals.payload.items[0].previousPrice, 200);

    const inStock = await getProducts("stockStatus=in-stock");
    assert.equal(inStock.response.status, 200);
    assert.equal(inStock.payload.items.length, 2, "missing stock must not be treated as available; only products with known positive stock should match");
    assert.deepEqual(inStock.payload.items.map((item) => item.name).sort(), ["Acme Flash Sale Jacket", "Classic Acme Tee"].sort(), "in-stock filtering should include only products with known positive stock");
    assert.ok(inStock.payload.items.every((item) => item.sku === undefined), "Seller SKUs must remain private in public catalogue responses");

    const soldOut = await getProducts("stockStatus=sold-out");
    assert.equal(soldOut.response.status, 200);
    assert.equal(soldOut.payload.items.length, 1, "unknown stock must not be mislabelled as sold out either");
    assert.equal(soldOut.payload.items[0].name, "Globex Desk Chair", "only the known zero-stock product should be sold out");
    assert.equal(soldOut.payload.items[0].sku, undefined, "Seller SKU must remain private in public catalogue responses");

    const hiddenStoreSearch = await getProducts("q=Hidden%20Wholesale");
    assert.equal(hiddenStoreSearch.response.status, 200);
    assert.equal(hiddenStoreSearch.payload.items.length, 0,
      "unpublished seller store names must not be searchable");

    const invalidPriceRange = await getProducts("minPrice=90&maxPrice=80");
    assert.equal(invalidPriceRange.response.status, 400);

    const allRemaining = await getProducts("limit=60&sort=price-low");
    assert.equal(allRemaining.response.status, 200);
    assert.equal(allRemaining.payload.pagination.total, 4);
    assert.equal(allRemaining.payload.items.length, 4);
    assert.ok(allRemaining.payload.items.every((item) => item.status === undefined),
      "internal listing status must not leak into the public response");
  } finally {
    await db.dropDatabase().catch(() => {});
    await client.close();
  }
});
