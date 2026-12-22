import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

test("pricing API uses environment-aware database selection and the transactional writer", async () => {
  const route = await readFile(new URL("../src/app/api/pricing/route.ts", import.meta.url), "utf8");
  const helper = await readFile(new URL("../src/lib/pricing-config.ts", import.meta.url), "utf8");

  assert.match(route, /const db = await getDatabase\(\)/, "use the environment-aware database helper");
  assert.match(route, /const client = await getMongoClient\(\)/, "use the matching shared MongoDB client");
  assert.match(route, /updateMarketplacePricingWithAudit\(db, client, user\._id, pricing\)/);
  assert.doesNotMatch(route, /client\.db\(process\.env\.MONGODB_DB/, "do not bypass staging database selection");
  assert.match(helper, /findOne\([\s\S]*?\{ session \}/, "read the current pricing version in the transaction");
  assert.match(helper, /updateOne\([\s\S]*?\{ upsert: true, session \}/, "write pricing in the transaction");
  assert.match(helper, /insertOne\([\s\S]*?\{ session \}/, "write audit record in the same transaction");
  assert.match(helper, /saved\?\.pricing\?\.version/, "derive the version from persisted pricing");
  assert.doesNotMatch(helper, /version:\s*Number\(pricing\.version/, "do not trust a client-provided version");
});

const pricingIntegrationUri = process.env.PRICING_TEST_MONGODB_URI;
const pricingIntegrationDb = process.env.PRICING_TEST_MONGODB_DB;
if (pricingIntegrationUri && pricingIntegrationDb) test("real MongoDB pricing audit rollback and concurrency integration (explicit opt-in)", async () => {
  const uri = pricingIntegrationUri;
  const dbName = pricingIntegrationDb;

  let parsed;
  try {
    parsed = new URL(uri);
  } catch {
    throw new Error("PRICING_TEST_MONGODB_URI must be a valid MongoDB URI.");
  }

  const allowedHosts = new Set(["127.0.0.1", "localhost", "::1", "[::1]"]);
  if (
    parsed.protocol !== "mongodb:" ||
    !allowedHosts.has(parsed.hostname.toLowerCase()) ||
    dbName !== "kejetia_pricing_test"
  ) {
    throw new Error("Refusing pricing integration test: only loopback MongoDB / kejetia_pricing_test is allowed.");
  }

  const { MongoClient } = await import("mongodb");
  const { updateMarketplacePricingWithAudit } = await import("../src/lib/pricing-config.ts");
  const client = new MongoClient(uri, {
    serverSelectionTimeoutMS: 8000,
    appName: "KejetiaPricingAuditIntegrationTest",
    maxPoolSize: 6,
  });

  const db = client.db(dbName);
  const pricingCollection = db.collection("pricing_configs");
  const auditCollection = db.collection("admin_audit_log");
  const initialPricing = {
    currency: "GHS",
    version: 7,
    marker: "before-failed-write",
    productPromotions: { durationPackages: [{ id: "starter", days: 7, priceGHS: 50 }] },
    entityAdvertising: { fixedPackages: [{ id: "banner", days: 7, priceGHS: 250 }] },
  };
  const candidatePricing = {
    currency: "GHS",
    version: 999999,
    marker: "proposed-update",
    productPromotions: { durationPackages: [{ id: "starter", days: 7, priceGHS: 65 }] },
    entityAdvertising: { fixedPackages: [{ id: "banner", days: 7, priceGHS: 275 }] },
  };

  try {
    await client.connect();
    // This database name and loopback-only URI are guarded above. Never point
    // this destructive test harness at a production or hosted MongoDB cluster.
    await db.dropDatabase();
    await db.createCollection("pricing_configs");
    await db.createCollection("admin_audit_log");
    await pricingCollection.insertOne({
      key: "marketplace-default",
      pricing: initialPricing,
      createdAt: new Date("2026-01-01T00:00:00.000Z"),
      updatedAt: new Date("2026-01-01T00:00:00.000Z"),
      updatedBy: "primary",
    });

    // Force the audit insert to fail through MongoDB validation. Since both
    // writes use the same transaction, pricing must remain unchanged.
    await db.command({
      collMod: "admin_audit_log",
      validator: {
        $jsonSchema: {
          bsonType: "object",
          required: ["integrationRollbackOnlyMarker"],
        },
      },
      validationLevel: "strict",
      validationAction: "error",
    });

    await assert.rejects(
      updateMarketplacePricingWithAudit(db, client, "primary", candidatePricing),
      /validation/i,
    );
    const afterRollback = await pricingCollection.findOne({ key: "marketplace-default" });
    assert.equal(afterRollback?.pricing?.version, 7, "failed audit write must roll back the pricing version");
    assert.equal(afterRollback?.pricing?.marker, "before-failed-write", "failed audit write must preserve old prices");
    assert.equal(await auditCollection.countDocuments({ action: "marketplace_pricing_updated" }), 0);

    await db.command({
      collMod: "admin_audit_log",
      validator: {},
      validationLevel: "strict",
      validationAction: "error",
    });

    const saved = await updateMarketplacePricingWithAudit(db, client, "primary", candidatePricing);
    assert.equal(saved.version, 8, "version must follow persisted state, not the client-supplied 999999");
    assert.equal(saved.marker, "proposed-update");
    assert.equal(await auditCollection.countDocuments({ action: "marketplace_pricing_updated", pricingVersion: 8 }), 1);

    // Concurrent transactions must serialize via MongoDB write conflicts/retries
    // and assign distinct, monotonic versions.
    const concurrent = await Promise.all([
      updateMarketplacePricingWithAudit(db, client, "primary", {
        ...candidatePricing,
        marker: "concurrent-a",
        version: 1,
      }),
      updateMarketplacePricingWithAudit(db, client, "primary", {
        ...candidatePricing,
        marker: "concurrent-b",
        version: 1,
      }),
    ]);
    const versions = concurrent.map((entry) => entry.version).sort((a, b) => Number(a) - Number(b));
    assert.deepEqual(versions, [9, 10]);
    const finalPricing = await pricingCollection.findOne({ key: "marketplace-default" });
    assert.equal(finalPricing?.pricing?.version, 10);
    assert.equal(
      await auditCollection.countDocuments({ action: "marketplace_pricing_updated" }),
      3,
      "each successful pricing update must have one audit record, with no record from the rolled-back write",
    );
  } finally {
    // The guards above limit this database drop to the disposable loopback test DB.
    if (client.topology) await db.dropDatabase().catch(() => {});
    await client.close().catch(() => {});
  }
});
