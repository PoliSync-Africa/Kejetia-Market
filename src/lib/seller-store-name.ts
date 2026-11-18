import type { Db } from "mongodb";

export function normalizeStoreName(value: string): string {
  return value.normalize("NFKC").trim().replace(/\\s+/g, " ").toLocaleLowerCase("en");
}

let ensurePromise: Promise<void> | null = null;

/**
 * Safely migrates legacy shop names and installs the database-level uniqueness
 * constraint. Existing collisions stop registration instead of silently
 * allowing another duplicate or creating a misleading index.
 */
export async function ensureSellerStoreNameIndex(db: Db): Promise<void> {
  if (!ensurePromise) {
    ensurePromise = (async () => {
      const profiles = db.collection("seller_profiles");
      const rows = await profiles.find(
        { storeName: { $type: "string", $ne: "" } },
        { projection: { _id: 1, storeName: 1, storeNameNormalized: 1 } }
      ).toArray();

      const seen = new Map<string, string>();
      const operations = [];
      for (const row of rows) {
        const storeName = typeof row.storeName === "string" ? row.storeName : "";
        const normalized = normalizeStoreName(storeName);
        if (!normalized) continue;
        const prior = seen.get(normalized);
        if (prior && prior !== String(row._id)) {
          throw new Error("SELLER_STORE_NAME_LEGACY_DUPLICATES");
        }
        seen.set(normalized, String(row._id));
        if (row.storeNameNormalized !== normalized) {
          operations.push({
            updateOne: {
              filter: { _id: row._id },
              update: { $set: { storeNameNormalized: normalized } }
            }
          });
        }
      }
      if (operations.length) await profiles.bulkWrite(operations, { ordered: true });
      await profiles.createIndex(
        { storeNameNormalized: 1 },
        {
          unique: true,
          name: "uniq_seller_store_name_normalized",
          partialFilterExpression: { storeNameNormalized: { $type: "string" } }
        }
      );
    })().catch((error) => {
      ensurePromise = null;
      throw error;
    });
  }
  await ensurePromise;
}

export async function isSellerStoreNameTaken(
  db: Db,
  storeName: string,
  excludeUserId?: unknown
): Promise<boolean> {
  const normalized = normalizeStoreName(storeName);
  if (!normalized) return false;
  const query: Record<string, unknown> = { storeNameNormalized: normalized };
  if (excludeUserId !== undefined) query.userId = { $ne: excludeUserId };
  return Boolean(await db.collection("seller_profiles").findOne(query, { projection: { _id: 1 } }));
}
