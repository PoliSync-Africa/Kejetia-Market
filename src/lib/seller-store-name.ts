import type { Db } from "mongodb";

export const SELLER_STORE_NAME_INDEX = "uniq_seller_store_name_normalized";
const SELLER_STORE_NAME_MIGRATION_ID = "normalized-store-name-index-v1";

export function normalizeStoreName(value: string): string {
  return value.normalize("NFKC").trim().replace(/\s+/g, " ").toLocaleLowerCase("en");
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

/** Check the complete semantics of the migration-owned index, not only a matching subset. */
export function hasExpectedSellerStoreNameIndex(index: unknown): boolean {
  if (!isRecord(index) || index.name !== SELLER_STORE_NAME_INDEX || index.unique !== true ||
      !isRecord(index.key) || !isRecord(index.partialFilterExpression)) return false;

  const key = index.key;
  const partial = index.partialFilterExpression;
  if (Object.keys(key).length !== 1 || key.storeNameNormalized !== 1 ||
      Object.keys(partial).length !== 1 || !isRecord(partial.storeNameNormalized)) return false;

  const nameFilter = partial.storeNameNormalized;
  return Object.keys(nameFilter).length === 1 &&
    nameFilter.$type === "string" &&
    index.sparse !== true &&
    index.collation === undefined &&
    index.expireAfterSeconds === undefined;
}

const indexCheckPromises = new WeakMap<Db, Promise<void>>();

/**
 * Validate the index installed by the controlled migration. This function must
 * never backfill production documents or create indexes inside a user request.
 * If the migration has not run, callers fail closed with a service-unavailable
 * response rather than accepting names without database-enforced uniqueness.
 */
export async function assertSellerStoreNameIndex(db: Db): Promise<void> {
  const existing = indexCheckPromises.get(db);
  if (existing) {
    await existing;
    return;
  }

  const pending = (async () => {
    const indexes = await db.collection("seller_profiles").listIndexes().toArray();
    const index = indexes.find((candidate) => candidate.name === SELLER_STORE_NAME_INDEX);
    if (!hasExpectedSellerStoreNameIndex(index)) {
      throw new Error("SELLER_STORE_NAME_INDEX_NOT_READY");
    }
    const migration = await db.collection<{ _id: string; status?: string; indexName?: string; version?: number; databaseName?: string }>("seller_store_name_migrations").findOne({ _id: SELLER_STORE_NAME_MIGRATION_ID });
    if (migration?.status !== "complete" ||
        migration?.indexName !== SELLER_STORE_NAME_INDEX ||
        migration?.version !== 1 ||
        migration?.databaseName !== db.databaseName) {
      throw new Error("SELLER_STORE_NAME_INDEX_NOT_READY");
    }
  })();

  indexCheckPromises.set(db, pending);
  try {
    await pending;
  } catch (error) {
    if (indexCheckPromises.get(db) === pending) indexCheckPromises.delete(db);
    throw error;
  }
}

export function isSellerStoreNameDuplicateError(error: unknown): boolean {
  if (!error || typeof error !== "object") return false;
  const candidate = error as {
    code?: unknown;
    keyPattern?: Record<string, unknown>;
    keyValue?: Record<string, unknown>;
    index?: unknown;
    message?: unknown;
  };
  if (candidate.code !== 11000) return false;
  if (candidate.keyPattern && Object.prototype.hasOwnProperty.call(candidate.keyPattern, "storeNameNormalized")) return true;
  if (candidate.keyValue && Object.prototype.hasOwnProperty.call(candidate.keyValue, "storeNameNormalized")) return true;
  return candidate.index === SELLER_STORE_NAME_INDEX ||
    (typeof candidate.message === "string" && candidate.message.includes(SELLER_STORE_NAME_INDEX));
}

export async function isSellerStoreNameTaken(
  db: Db,
  storeName: string,
  excludeUserId?: unknown
): Promise<boolean> {
  const normalized = normalizeStoreName(storeName);
  if (!normalized) return false;

  const query: Record<string, unknown> = { storeNameNormalized: normalized };
  if (excludeUserId !== undefined) query.$nor = [{ userId: excludeUserId }, { userId: String(excludeUserId) }];
  return Boolean(await db.collection("seller_profiles").findOne(query, { projection: { _id: 1 } }));
}
