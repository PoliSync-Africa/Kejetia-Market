import type { Db } from "mongodb";

export function normalizeStoreName(value: string): string {
  return value.normalize("NFKC").trim().replace(/\s+/g, " ").toLocaleLowerCase("en");
}

// Cache per Db instance: tests, staging and production must never share an
// initialization promise, and a failed initialization must remain retryable.
const ensurePromises = new WeakMap<Db, Promise<void>>();

export async function ensureSellerStoreNameIndex(db: Db): Promise<void> {
  const existing = ensurePromises.get(db);
  if (existing) {
    await existing;
    return;
  }

  const pending = (async () => {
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
  })();

  ensurePromises.set(db, pending);
  try {
    await pending;
  } catch (error) {
    // Permit a retry after transient DB errors or after legacy collisions are
    // resolved; do not leave a rejected promise cached for the lifetime of the
    // server process.
    if (ensurePromises.get(db) === pending) ensurePromises.delete(db);
    throw error;
  }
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
