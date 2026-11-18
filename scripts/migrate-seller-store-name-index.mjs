import { MongoClient } from "mongodb";

const INDEX_NAME = "uniq_seller_store_name_normalized";
const args = new Set(process.argv.slice(2));
const valueFor = (flag) => {
  const index = process.argv.indexOf(flag);
  return index >= 0 ? process.argv[index + 1] : "";
};
const apply = args.has("--apply");
const dryRun = !apply;

function normalizeStoreName(value) {
  return value.normalize("NFKC").trim().replace(/\s+/g, " ").toLocaleLowerCase("en");
}

function hasExpectedIndex(index) {
  if (!index || typeof index !== "object" || Array.isArray(index) ||
      index.name !== INDEX_NAME || index.unique !== true ||
      !index.key || typeof index.key !== "object" || Array.isArray(index.key) ||
      !index.partialFilterExpression || typeof index.partialFilterExpression !== "object" ||
      Array.isArray(index.partialFilterExpression)) return false;

  const key = index.key;
  const partial = index.partialFilterExpression;
  const nameFilter = partial.storeNameNormalized;
  return Object.keys(key).length === 1 &&
    key.storeNameNormalized === 1 &&
    Object.keys(partial).length === 1 &&
    nameFilter !== null &&
    typeof nameFilter === "object" &&
    !Array.isArray(nameFilter) &&
    Object.keys(nameFilter).length === 1 &&
    nameFilter.$type === "string" &&
    index.sparse !== true &&
    index.collation === undefined &&
    index.expireAfterSeconds === undefined;
}

async function main() {
  if (apply && args.has("--dry-run")) throw new Error("Choose either --dry-run or --apply, not both.");
  const uri = process.env.MONGODB_URI;
  if (!uri) throw new Error("MONGODB_URI is required.");

  const client = new MongoClient(uri);
  try {
    await client.connect();
    const configuredDatabase = process.env.MONGODB_DB?.trim() || "KejetiaMarket";
    const db = client.db(configuredDatabase);
    const profiles = db.collection("seller_profiles");
    const rows = await profiles.find(
      { $or: [{ storeName: { $type: "string" } }, { storeNameNormalized: { $type: "string" } }] },
      { projection: { _id: 1, storeName: 1, storeNameNormalized: 1 } }
    ).toArray();
    const indexes = await profiles.listIndexes().toArray();
    const namedIndex = indexes.find((index) => index.name === INDEX_NAME);
    const sameKeyIndex = indexes.find((index) =>
      index.key?.storeNameNormalized === 1 && Object.keys(index.key || {}).length === 1
    );

    if (namedIndex && !hasExpectedIndex(namedIndex)) {
      throw new Error(`Index ${INDEX_NAME} exists but its options do not match the expected unique partial index. No changes were made.`);
    }
    if (!namedIndex && sameKeyIndex) {
      throw new Error(`An index named ${sameKeyIndex.name} already uses storeNameNormalized. Review it manually before applying this migration; no changes were made.`);
    }

    const seen = new Map();
    const duplicates = [];
    const blankNames = [];
    const missingSource = [];
    const operations = [];

    for (const row of rows) {
      if (typeof row.storeName !== "string") {
        missingSource.push(String(row._id));
        continue;
      }
      const normalized = normalizeStoreName(row.storeName);
      if (!normalized) {
        blankNames.push(String(row._id));
        continue;
      }
      const previous = seen.get(normalized);
      if (previous && previous !== String(row._id)) {
        duplicates.push({ normalizedName: normalized, ids: [previous, String(row._id)] });
      } else {
        seen.set(normalized, String(row._id));
      }
      if (row.storeNameNormalized !== normalized) {
        operations.push({
          updateOne: {
            filter: { _id: row._id },
            update: { $set: { storeNameNormalized: normalized } }
          }
        });
      }
    }

    console.log(`Database: ${db.databaseName}`);
    console.log(`Seller profiles inspected: ${rows.length}`);
    console.log(`Normalized names needing backfill: ${operations.length}`);
    console.log(`Expected unique index already present: ${hasExpectedIndex(namedIndex)}`);
    const migrationMarker = await db.collection("seller_store_name_migrations").findOne({ _id: "normalized-store-name-index-v1" });
    console.log(`Migration completion marker present: ${migrationMarker?.status === "complete" && migrationMarker?.version === 1 && migrationMarker?.indexName === INDEX_NAME && migrationMarker?.databaseName === db.databaseName}`);
    if (duplicates.length) console.error("Normalized shop-name collisions:", JSON.stringify(duplicates));
    if (blankNames.length) console.error("Profiles with blank/whitespace-only shop names:", JSON.stringify(blankNames));
    if (missingSource.length) console.error("Profiles have normalized names but no string storeName:", JSON.stringify(missingSource));

    if (duplicates.length || blankNames.length || missingSource.length) {
      throw new Error("Resolve the reported legacy data issues before applying the unique index. No writes were made.");
    }

    if (dryRun) {
      console.log("DRY RUN ONLY: no documents or indexes were changed.");
      console.log("To apply to staging, pass --apply --target staging --confirm-database <exact-database-name>.");
      return;
    }

    const target = valueFor("--target");
    const confirmedDatabase = valueFor("--confirm-database");
    if (!["staging", "production"].includes(target)) {
      throw new Error("Applying the migration requires --target staging or --target production.");
    }
    if (!confirmedDatabase || confirmedDatabase !== db.databaseName) {
      throw new Error("The value passed to --confirm-database must exactly match the connected MongoDB database name. No writes were made.");
    }
    // Production DBs must not be migratable by accidentally labelling them staging.
    // KejetiaMarket is the known production DB; production can also be pinned via env.
    const productionDatabaseName = process.env.SELLER_STORE_NAME_MIGRATION_PRODUCTION_DATABASE?.trim() || "KejetiaMarket";
    const isKnownProductionDatabase = db.databaseName === productionDatabaseName || db.databaseName === "KejetiaMarket";
    if (target === "staging") {
      const allowedStagingDatabases = (process.env.SELLER_STORE_NAME_MIGRATION_STAGING_DATABASES || "")
        .split(",").map((name) => name.trim()).filter(Boolean);
      const looksLikeStaging = /(?:^|[-_])(stage|staging|test)(?:$|[-_])/i.test(db.databaseName);
      if (isKnownProductionDatabase) {
        throw new Error("The connected database is the known production database and cannot be targeted as staging. No writes were made.");
      }
      if (!looksLikeStaging && !allowedStagingDatabases.includes(db.databaseName)) {
        throw new Error("Staging database name must include stage, staging, or test, or be listed exactly in SELLER_STORE_NAME_MIGRATION_STAGING_DATABASES. No writes were made.");
      }
    }
    if (target === "production") {
      if (db.databaseName !== productionDatabaseName) {
        throw new Error("Production apply requires the exact SELLER_STORE_NAME_MIGRATION_PRODUCTION_DATABASE (defaults to KejetiaMarket) database name. No writes were made.");
      }
      if (!args.has("--allow-production") || process.env.SELLER_STORE_NAME_MIGRATION_ALLOW_PRODUCTION !== "true") {
        throw new Error("Production apply requires both --allow-production and SELLER_STORE_NAME_MIGRATION_ALLOW_PRODUCTION=true. No writes were made.");
      }
    }
    if (operations.length) {
      await profiles.bulkWrite(operations, { ordered: true });
    }
    await profiles.createIndex(
      { storeNameNormalized: 1 },
      {
        unique: true,
        name: INDEX_NAME,
        partialFilterExpression: { storeNameNormalized: { $type: "string" } }
      }
    );
    const verifiedIndex = (await profiles.listIndexes().toArray()).find((index) => index.name === INDEX_NAME);
    if (!hasExpectedIndex(verifiedIndex)) {
      throw new Error(`Index ${INDEX_NAME} was created but its exact unique partial definition could not be verified. The completion marker was not written.`);
    }

    const completedAt = new Date();
    const migrations = db.collection("seller_store_name_migrations");
    await migrations.updateOne(
      { _id: "normalized-store-name-index-v1" },
      {
        $set: { status: "complete", version: 1, indexName: INDEX_NAME, databaseName: db.databaseName, completedAt },
        $setOnInsert: { createdAt: completedAt }
      },
      { upsert: true }
    );
    const completedMarker = await migrations.findOne({ _id: "normalized-store-name-index-v1" });
    if (
      completedMarker?.status !== "complete" ||
      completedMarker?.version !== 1 ||
      completedMarker?.indexName !== INDEX_NAME ||
      completedMarker?.databaseName !== db.databaseName
    ) {
      throw new Error("Migration completion marker could not be verified.");
    }
    console.log(`Migration applied and verified on explicitly confirmed ${target} database ${db.databaseName}.`);
    console.log(`Backfilled ${operations.length} profiles and verified exact unique partial index ${INDEX_NAME} plus completion marker.`);
  } finally {
    await client.close();
  }
}

main().catch((error) => {
  console.error(error instanceof Error ? error.message : "Shop-name migration failed.");
  process.exitCode = 1;
});
