#!/usr/bin/env node
/**
 * Safely create a unique index allowing at most one pending/approved
 * advertiser application per user.
 *
 * Default is a read-only preflight. Creating the index requires:
 *   --apply --confirm=advertiser-application-unique-index --confirm-backup
 *
 * Required environment: MONGODB_URI and explicit MONGODB_DB.
 * Existing active duplicates cause a fail-closed exit; this script never
 * merges or deletes applications.
 */
import { MongoClient } from "mongodb";

const APPLY = process.argv.includes("--apply");
const CONFIRM = process.argv.includes("--confirm=advertiser-application-unique-index");
const BACKUP_CONFIRM = process.argv.includes("--confirm-backup");
const INDEX_NAME = "uniq_active_advertiser_application_per_user";

async function main() {
  if (APPLY && (!CONFIRM || !BACKUP_CONFIRM)) {
    throw new Error("Index creation requires --apply --confirm=advertiser-application-unique-index --confirm-backup after verifying a recoverable database backup.");
  }
  if (!APPLY && (CONFIRM || BACKUP_CONFIRM)) {
    throw new Error("Confirmation flags may only be used with --apply.");
  }

  const uri = process.env.MONGODB_URI;
  const dbName = process.env.MONGODB_DB;
  if (!uri) throw new Error("MONGODB_URI is not configured.");
  if (!dbName?.trim()) throw new Error("MONGODB_DB must explicitly name the intended database.");

  const client = new MongoClient(uri, { serverSelectionTimeoutMS: 10000 });
  try {
    await client.connect();
    const collection = client.db(dbName).collection("advertiser_applications");
    const duplicates = await collection.aggregate([
      { $match: { status: { $in: ["pending", "approved"] }, userId: { $exists: true, $ne: null } } },
      { $group: { _id: "$userId", count: { $sum: 1 } } },
      { $match: { count: { $gt: 1 } } },
      { $count: "duplicateUsers" }
    ]).toArray();
    const duplicateUsers = duplicates[0]?.duplicateUsers ?? 0;

    console.log(JSON.stringify({
      mode: APPLY ? "APPLY" : "DRY RUN",
      database: dbName,
      collection: "advertiser_applications",
      duplicateUsers,
      indexName: INDEX_NAME,
      indexCreated: false
    }, null, 2));

    if (duplicateUsers > 0) {
      throw new Error("Preflight failed: active duplicate applications exist. Review and resolve them manually before creating the unique index. No records were changed.");
    }
    if (!APPLY) {
      console.log("Dry run only. No index was created.");
      return;
    }

    await collection.createIndex(
      { userId: 1 },
      {
        name: INDEX_NAME,
        unique: true,
        partialFilterExpression: { status: { $in: ["pending", "approved"] } }
      }
    );
    console.log("Unique index created successfully.");
  } finally {
    await client.close();
  }
}

main().catch((error) => {
  console.error(error instanceof Error ? error.message : "Index migration failed.");
  process.exitCode = 1;
});
