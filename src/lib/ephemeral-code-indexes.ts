import type { Db } from "mongodb";

let expiryIndexesPromise: Promise<void> | null = null;

/**
 * MongoDB TTL deletion is asynchronous. These indexes are a storage-cleanup
 * safeguard; request handlers must still check expiresAt before accepting a code.
 */
export async function ensureEphemeralCodeIndexes(db: Db) {
  if (!expiryIndexesPromise) {
    expiryIndexesPromise = Promise.all([
      db.collection("email_verification_codes").createIndex(
        { expiresAt: 1 },
        { expireAfterSeconds: 0, name: "email_verification_codes_expiry" }
      ),
      db.collection("password_reset_codes").createIndex(
        { expiresAt: 1 },
        { expireAfterSeconds: 0, name: "password_reset_codes_expiry" }
      ),
      db.collection("seller_phone_verification_challenges").createIndex(
        { expiresAt: 1 },
        { expireAfterSeconds: 0, name: "seller_phone_verification_challenges_expiry" }
      ),
      db.collection("seller_email_verification_challenges").createIndex(
        { expiresAt: 1 },
        { expireAfterSeconds: 0, name: "seller_email_verification_challenges_expiry" }
      ),
      db.collection("ai_rate_limits").createIndex(
        { expiresAt: 1 },
        { expireAfterSeconds: 0, name: "ai_rate_limits_expiry" }
      )
    ]).then(() => undefined).catch((error) => {
      expiryIndexesPromise = null;
      throw error;
    });
  }
  await expiryIndexesPromise;
}
