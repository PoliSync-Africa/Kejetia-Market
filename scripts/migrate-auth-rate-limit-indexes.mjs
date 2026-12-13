import { MongoClient } from "mongodb";

const args = new Set(process.argv.slice(2));
const valueFor = (flag) => {
  const index = process.argv.indexOf(flag);
  return index >= 0 ? process.argv[index + 1] : "";
};
const apply = args.has("--apply");

async function main() {
  if (apply && args.has("--dry-run")) throw new Error("Choose either --dry-run or --apply, not both.");
  const uri = process.env.MONGODB_URI;
  if (!uri) throw new Error("MONGODB_URI is required.");

  // A database name alone does not prove staging isolation: a staging-named
  // database can exist on a production cluster. Require the operator to
  // explicitly confirm the exact URI hostname before any write-capable run.
  if (apply) {
    const confirmedHost = valueFor("--confirm-host");
    let actualHost;
    try {
      actualHost = new URL(uri).hostname;
    } catch {
      throw new Error("MONGODB_URI must be a valid MongoDB connection URI.");
    }
    if (!confirmedHost || confirmedHost !== actualHost) {
      throw new Error("Pass --confirm-host with the exact MongoDB URI hostname. No writes were made.");
    }
  }

  const client = new MongoClient(uri);
  try {
    await client.connect();
    const databaseName = process.env.MONGODB_DB?.trim() || "KejetiaMarket";
    const db = client.db(databaseName);
    const limits = db.collection("auth_rate_limits");

    const duplicates = await limits.aggregate([
      { $match: { key: { $type: "string" } } },
      { $sort: { windowStart: -1, _id: 1 } },
      {
        $group: {
          _id: "$key",
          ids: { $push: "$_id" },
          count: { $sum: { $ifNull: ["$count", 0] } },
          windowStart: { $first: "$windowStart" },
          expiresAt: { $max: "$expiresAt" }
        }
      },
      { $match: { $expr: { $gt: [{ $size: "$ids" }, 1] } } }
    ]).toArray();

    const indexes = await limits.listIndexes().toArray().catch((error) => {
      if (error?.code === 26) return [];
      throw error;
    });
    const keyIndexes = indexes.filter((index) =>
      Object.keys(index.key || {}).length === 1 && index.key.key === 1
    );
    const expiryIndexes = indexes.filter((index) =>
      Object.keys(index.key || {}).length === 1 && index.key.expiresAt === 1
    );
    const keyIndexReady = keyIndexes.some((index) =>
      index.unique === true &&
      index.name === "auth_rate_limit_key_unique" &&
      index.partialFilterExpression?.key?.$type === "string"
    );
    const expiryIndexReady = expiryIndexes.some((index) =>
      index.name === "auth_rate_limit_expiry" && index.expireAfterSeconds === 0
    );

    console.log(`Database: ${db.databaseName}`);
    console.log(`Duplicate rate-limit keys needing consolidation: ${duplicates.length}`);
    console.log(`Unique key index ready: ${keyIndexReady}`);
    console.log(`Expiry index ready: ${expiryIndexReady}`);
    if (!apply) {
      console.log("DRY RUN ONLY: no documents or indexes were changed.");
      console.log("Apply only to a confirmed staging database using --apply --target staging --confirm-database <exact-name>.");
      return;
    }

    const target = valueFor("--target");
    const confirmedDatabase = valueFor("--confirm-database");
    if (target !== "staging") {
      throw new Error("This migration only supports --target staging. Production migrations are deliberately blocked.");
    }
    if (!confirmedDatabase || confirmedDatabase !== db.databaseName) {
      throw new Error("Pass --confirm-database with the exact connected database name. No writes were made.");
    }
    if (/^(KejetiaMarket|kejetia_mfa_staging)$/i.test(db.databaseName) ||
        !/(?:^|[-_])(stage|staging|test)(?:$|[-_])/i.test(db.databaseName)) {
      throw new Error("Refusing to write: database name is production, reserved, or does not clearly identify staging/test.");
    }

    const conflictingNamedKeyIndex = keyIndexes.find((index) =>
      index.name === "auth_rate_limit_key_unique" &&
      (index.unique !== true ||
       index.partialFilterExpression?.key === undefined ||
       typeof index.partialFilterExpression.key !== "object" ||
       index.partialFilterExpression.key.$type !== "string")
    );
    if (conflictingNamedKeyIndex) {
      throw new Error("The expected unique-key index name exists with incompatible options. Review indexes manually; no data changes were made.");
    }

    // Merge legacy duplicates before the unique index is created. Counts are
    // summed conservatively to avoid resetting an active abuse-control window.
    for (const duplicate of duplicates) {
      const [keepId, ...removeIds] = duplicate.ids;
      if (!keepId || !removeIds.length) continue;
      await limits.updateOne(
        { _id: keepId },
        { $set: {
          count: duplicate.count,
          ...(duplicate.windowStart ? { windowStart: duplicate.windowStart } : {}),
          ...(duplicate.expiresAt ? { expiresAt: duplicate.expiresAt } : {})
        } }
      );
      await limits.deleteMany({ _id: { $in: removeIds } });
    }

    for (const index of keyIndexes) {
      if (index.name !== "auth_rate_limit_key_unique" || index.unique !== true) {
        await limits.dropIndex(index.name);
      }
    }
    await limits.createIndex(
      { key: 1 },
      {
        unique: true,
        partialFilterExpression: { key: { $type: "string" } },
        name: "auth_rate_limit_key_unique"
      }
    );

    for (const index of expiryIndexes) {
      if (index.name !== "auth_rate_limit_expiry" || index.expireAfterSeconds !== 0) {
        await limits.dropIndex(index.name);
      }
    }
    if (!expiryIndexReady) {
      await limits.createIndex(
        { expiresAt: 1 },
        { expireAfterSeconds: 0, name: "auth_rate_limit_expiry" }
      );
    }

    const verified = await limits.listIndexes().toArray();
    const verifiedKey = verified.some((index) =>
      index.name === "auth_rate_limit_key_unique" &&
      index.unique === true &&
      index.key?.key === 1 &&
      index.partialFilterExpression?.key?.$type === "string"
    );
    const verifiedExpiry = verified.some((index) =>
      index.name === "auth_rate_limit_expiry" &&
      index.key?.expiresAt === 1 &&
      index.expireAfterSeconds === 0
    );
    if (!verifiedKey || !verifiedExpiry) {
      throw new Error("Index verification failed after migration. Stop and review the staging database before deployment.");
    }
    console.log("Staging migration completed; unique-key and expiry indexes verified.");
  } finally {
    await client.close();
  }
}

main().catch((error) => {
  console.error(error instanceof Error ? error.message : "Auth rate-limit index migration failed.");
  process.exitCode = 1;
});
