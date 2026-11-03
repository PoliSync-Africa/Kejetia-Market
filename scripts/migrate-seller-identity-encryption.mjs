#!/usr/bin/env node
/**
 * One-time migration for plaintext seller identity fields.
 *
 * Safe by default: without --apply, this script only reports counts.
 * To write, pass all three:
 *   --apply --confirm=encrypt-seller-identity --confirm-backup
 *
 * Required environment:
 *   MONGODB_URI
 *   MONGODB_DB (must explicitly name the intended database)
 *   SELLER_IDENTITY_ENCRYPTION_KEY (base64-encoded 32-byte key)
 *
 * Before write mode, verify a recent, recoverable database backup.
 * Never logs identity values or document contents.
 */
import { createCipheriv, createDecipheriv, randomBytes } from "node:crypto";
import { MongoClient } from "mongodb";

const PREFIX = "enc:v1:";
const ALGORITHM = "aes-256-gcm";
const IV_LENGTH = 12;
const TAG_LENGTH = 16;
const CONFIRMATION = "--confirm=encrypt-seller-identity";
const BACKUP_CONFIRMATION = "--confirm-backup";
const APPLY = process.argv.includes("--apply");
const CONFIRMED = process.argv.includes(CONFIRMATION);
const BACKUP_CONFIRMED = process.argv.includes(BACKUP_CONFIRMATION);
const limitArg = process.argv.find((arg) => arg.startsWith("--limit="));
const limit = limitArg ? Number(limitArg.slice("--limit=".length)) : 0;

function readKey() {
  const encoded = process.env.SELLER_IDENTITY_ENCRYPTION_KEY;
  if (!encoded) throw new Error("SELLER_IDENTITY_ENCRYPTION_KEY is not configured.");
  const key = Buffer.from(encoded, "base64");
  if (key.length !== 32 || key.toString("base64") !== encoded) {
    throw new Error("SELLER_IDENTITY_ENCRYPTION_KEY must be a valid base64-encoded 32-byte key.");
  }
  return key;
}

function encrypt(value, key) {
  const iv = randomBytes(IV_LENGTH);
  const cipher = createCipheriv(ALGORITHM, key, iv);
  const encrypted = Buffer.concat([cipher.update(value, "utf8"), cipher.final()]);
  const tag = cipher.getAuthTag();
  return PREFIX + Buffer.concat([iv, tag, encrypted]).toString("base64");
}

function isEncrypted(value) {
  return typeof value === "string" && value.startsWith(PREFIX);
}

function isPlaintext(value) {
  return typeof value === "string" && value.length > 0 && !isEncrypted(value);
}

function isValidEncryptedValue(value, key) {
  if (!isEncrypted(value)) return false;

  const encodedPayload = value.slice(PREFIX.length);
  const payload = Buffer.from(encodedPayload, "base64");
  if (
    payload.length < IV_LENGTH + TAG_LENGTH ||
    payload.toString("base64") !== encodedPayload
  ) {
    return false;
  }

  try {
    const iv = payload.subarray(0, IV_LENGTH);
    const tag = payload.subarray(IV_LENGTH, IV_LENGTH + TAG_LENGTH);
    const ciphertext = payload.subarray(IV_LENGTH + TAG_LENGTH);
    const decipher = createDecipheriv(ALGORITHM, key, iv);
    decipher.setAuthTag(tag);
    decipher.update(ciphertext);
    decipher.final();
    return true;
  } catch {
    return false;
  }
}

async function main() {
  if (limitArg && (!Number.isSafeInteger(limit) || limit < 1)) {
    throw new Error("--limit must be a positive whole number.");
  }
  if (APPLY && (!CONFIRMED || !BACKUP_CONFIRMED)) {
    throw new Error(
      "Write mode requires --apply, --confirm=encrypt-seller-identity, and --confirm-backup after verifying a recoverable database backup."
    );
  }
  if (!APPLY && (CONFIRMED || BACKUP_CONFIRMED)) {
    throw new Error("Confirmation flags are only valid alongside --apply.");
  }

  const uri = process.env.MONGODB_URI;
  if (!uri) throw new Error("MONGODB_URI is not configured.");
  const dbName = process.env.MONGODB_DB;
  if (!dbName || !dbName.trim()) {
    throw new Error("MONGODB_DB must explicitly name the intended database.");
  }
  const key = readKey();
  const client = new MongoClient(uri, { serverSelectionTimeoutMS: 10000 });
  const counts = {
    mode: APPLY ? "APPLY" : "DRY RUN",
    scannedProfiles: 0,
    dateOfBirthPlaintext: 0,
    ghanaCardNumberPlaintext: 0,
    alreadyEncryptedValues: 0,
    malformedEncryptedValues: 0,
    skippedMissingOrEmptyValues: 0,
    encryptedValues: 0,
    writeConflicts: 0,
    errors: 0
  };

  try {
    await client.connect();
    const collection = client.db(dbName).collection("seller_profiles");
    const findOptions = {
      projection: { dateOfBirth: 1, ghanaCardNumber: 1 },
      ...(limit ? { limit } : {})
    };

    // Preflight the complete target set before any writes. Malformed ciphertext
    // causes a fail-closed exit so write mode cannot partially migrate the set.
    for await (const profile of collection.find({}, findOptions)) {
      counts.scannedProfiles += 1;
      for (const field of ["dateOfBirth", "ghanaCardNumber"]) {
        const value = profile[field];
        if (isEncrypted(value)) {
          if (isValidEncryptedValue(value, key)) {
            counts.alreadyEncryptedValues += 1;
          } else {
            counts.malformedEncryptedValues += 1;
          }
          continue;
        }
        if (!isPlaintext(value)) {
          counts.skippedMissingOrEmptyValues += 1;
          continue;
        }
        if (field === "dateOfBirth") counts.dateOfBirthPlaintext += 1;
        if (field === "ghanaCardNumber") counts.ghanaCardNumberPlaintext += 1;
      }
    }

    if (counts.malformedEncryptedValues > 0) {
      console.log(JSON.stringify(counts, null, 2));
      console.error("Preflight failed: malformed or undecryptable encrypted values were found. No writes were performed.");
      process.exitCode = 2;
      return;
    }

    if (!APPLY) {
      console.log(JSON.stringify(counts, null, 2));
      return;
    }

    // Re-read after preflight and use optimistic concurrency checks for each field.
    for await (const profile of collection.find({}, findOptions)) {
      for (const field of ["dateOfBirth", "ghanaCardNumber"]) {
        const value = profile[field];
        if (!isPlaintext(value)) continue;

        try {
          const result = await collection.updateOne(
            { _id: profile._id, [field]: value },
            { $set: { [field]: encrypt(value, key), identityEncryptionUpdatedAt: new Date() } }
          );
          if (result.modifiedCount === 1) {
            counts.encryptedValues += 1;
          } else {
            // The field changed after it was read. Do not overwrite the newer value.
            counts.writeConflicts += 1;
          }
        } catch {
          // Avoid logging document IDs or any identity data.
          counts.errors += 1;
        }
      }
    }

    console.log(JSON.stringify(counts, null, 2));
    if (counts.errors > 0 || counts.writeConflicts > 0) {
      process.exitCode = 2;
    }
  } finally {
    await client.close();
  }
}

main().catch((error) => {
  console.error(error instanceof Error ? error.message : "Migration failed.");
  process.exitCode = 1;
});
