import type { Db } from "mongodb";

type AuthRateLimitRecord = {
  key: string;
  count: number;
  windowStart: Date;
  expiresAt: Date;
};

type RateLimitIndexInfo = {
  name: string;
  key: Record<string, number>;
  unique?: boolean;
  expireAfterSeconds?: number;
  partialFilterExpression?: Record<string, unknown>;
};

// Read-only preflight is cached per process. Index creation, duplicate cleanup,
// and index repair belong to scripts/migrate-auth-rate-limit-indexes.mjs and
// must never run on an authentication request.
const rateLimitIndexesByDb = new WeakMap<Db, Promise<void>>();

export async function ensureAuthRateLimitIndexes(db: Db) {
  let rateLimitIndexesPromise = rateLimitIndexesByDb.get(db);
  if (!rateLimitIndexesPromise) {
    rateLimitIndexesPromise = (async () => {
      const limits = db.collection("auth_rate_limits");
      let indexes: RateLimitIndexInfo[];
      try {
        indexes = await limits.listIndexes().toArray() as RateLimitIndexInfo[];
      } catch (error) {
        if (error && typeof error === "object" && "code" in error && Number(error.code) === 26) {
          throw new Error("Auth rate-limit indexes are missing. Run the guarded auth rate-limit migration before serving traffic.");
        }
        throw error;
      }

      const keyIndex = indexes.find(index =>
        index.name === "auth_rate_limit_key_unique" &&
        Object.keys(index.key || {}).length === 1 &&
        index.key.key === 1 &&
        index.unique === true &&
        index.partialFilterExpression?.key !== undefined &&
        typeof index.partialFilterExpression.key === "object" &&
        index.partialFilterExpression.key !== null &&
        (index.partialFilterExpression.key as Record<string, unknown>).$type === "string"
      );
      const expiryIndex = indexes.find(index =>
        index.name === "auth_rate_limit_expiry" &&
        Object.keys(index.key || {}).length === 1 &&
        index.key.expiresAt === 1 &&
        index.expireAfterSeconds === 0
      );

      if (!keyIndex || !expiryIndex) {
        throw new Error("Auth rate-limit indexes are missing or misconfigured. Run the guarded auth rate-limit migration before serving traffic.");
      }
    })().catch(error => {
      rateLimitIndexesByDb.delete(db);
      throw error;
    });
    rateLimitIndexesByDb.set(db, rateLimitIndexesPromise);
  }
  await rateLimitIndexesPromise;
}

export async function consumeAuthRateLimit(
  db: Db,
  key: string,
  limit: number,
  windowMs: number,
  now = new Date()
): Promise<boolean> {
  await ensureAuthRateLimitIndexes(db);

  const cutoff = new Date(now.getTime() - windowMs);
  const limits = db.collection<AuthRateLimitRecord>("auth_rate_limits");
  await limits.updateOne(
    { key },
    [{
      $set: {
        windowStart: { $cond: [{ $gt: ["$windowStart", cutoff] }, "$windowStart", now] },
        count: {
          $cond: [
            { $gt: ["$windowStart", cutoff] },
            { $add: [{ $ifNull: ["$count", 0] }, 1] },
            1
          ]
        },
        expiresAt: new Date(now.getTime() + windowMs)
      }
    }],
    { upsert: true }
  );
  const record = await limits.findOne({ key }, { projection: { count: 1 } });
  return Number(record?.count || 0) <= limit;
}
