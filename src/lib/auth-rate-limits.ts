import type { Db, ObjectId } from "mongodb";

type AuthRateLimitRecord = {
  key: string;
  count: number;
  windowStart: Date;
  expiresAt: Date;
};

type DuplicateRateLimitGroup = {
  _id: string;
  ids: ObjectId[];
  count: number;
  windowStart?: Date;
  expiresAt?: Date;
};

type RateLimitIndexInfo = {
  name: string;
  key: Record<string, number>;
  unique?: boolean;
  expireAfterSeconds?: number;
};

let rateLimitIndexesPromise: Promise<void> | null = null;

function errorCode(error: unknown): number {
  if (!error || typeof error !== "object" || !("code" in error)) return 0;
  return Number(error.code);
}

async function mergeDuplicateRateLimitKeys(db: Db) {
  const limits = db.collection("auth_rate_limits");
  const duplicates = await limits.aggregate<DuplicateRateLimitGroup>([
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

  for (const duplicate of duplicates) {
    const [keepId, ...removeIds] = duplicate.ids;
    if (!keepId || removeIds.length === 0) continue;

    await limits.updateOne(
      { _id: keepId },
      {
        $set: {
          count: duplicate.count,
          ...(duplicate.windowStart ? { windowStart: duplicate.windowStart } : {}),
          ...(duplicate.expiresAt ? { expiresAt: duplicate.expiresAt } : {})
        }
      }
    );
    await limits.deleteMany({ _id: { $in: removeIds } });
  }
}

async function createRateLimitIndexes(db: Db) {
  const limits = db.collection("auth_rate_limits");

  for (let attempt = 0; attempt < 3; attempt++) {
    await mergeDuplicateRateLimitKeys(db);

    let indexes: RateLimitIndexInfo[] = [];
    try {
      indexes = await limits.listIndexes().toArray() as RateLimitIndexInfo[];
    } catch (error) {
      if (errorCode(error) !== 26) throw error;
    }

    const keyIndex = indexes.find(index => {
      const keys = Object.keys(index.key || {});
      return keys.length === 1 && index.key.key === 1;
    });

    if (keyIndex && keyIndex.unique !== true) {
      try {
        await limits.dropIndex(keyIndex.name);
      } catch (error) {
        // Another application instance may have removed the legacy index first.
        if (errorCode(error) !== 27) throw error;
      }
    }

    try {
      if (!keyIndex || keyIndex.unique !== true) {
        await limits.createIndex(
          { key: 1 },
          {
            unique: true,
            partialFilterExpression: { key: { $type: "string" } },
            name: "auth_rate_limit_key_unique"
          }
        );
      }
      break;
    } catch (error) {
      if (errorCode(error) !== 11000 || attempt === 2) throw error;
    }
  }

  let indexes: RateLimitIndexInfo[] = [];
  try {
    indexes = await limits.listIndexes().toArray() as RateLimitIndexInfo[];
  } catch (error) {
    if (errorCode(error) !== 26) throw error;
  }
  const expiryIndex = indexes.find(index => {
    const keys = Object.keys(index.key || {});
    return keys.length === 1 && index.key.expiresAt === 1;
  });
  if (expiryIndex && expiryIndex.expireAfterSeconds !== 0) {
    await limits.dropIndex(expiryIndex.name);
  }
  if (!expiryIndex || expiryIndex.expireAfterSeconds !== 0) {
    await limits.createIndex(
      { expiresAt: 1 },
      { expireAfterSeconds: 0, name: "auth_rate_limit_expiry" }
    );
  }
}

export async function ensureAuthRateLimitIndexes(db: Db) {
  if (!rateLimitIndexesPromise) {
    rateLimitIndexesPromise = createRateLimitIndexes(db).catch(error => {
      rateLimitIndexesPromise = null;
      throw error;
    });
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
