export const DEFAULT_MONGODB_MAX_POOL_SIZE = 30;
export const MAX_MONGODB_MAX_POOL_SIZE = 100;

export type MongoPoolOptions = {
  maxPoolSize: number;
  maxConnecting: number;
  waitQueueTimeoutMS: number;
  maxIdleTimeMS: number;
};

/**
 * Keep the per-process MongoDB pool configurable so it can be budgeted against
 * the database tier and the number of app instances. Do not set this equal to
 * the number of users: a pool connection is a database socket, not a user slot.
 */
export function getMongoPoolOptions(
  rawValue: string | undefined = process.env.MONGODB_MAX_POOL_SIZE
): MongoPoolOptions {
  const raw = rawValue?.trim();
  const maxPoolSize = raw ? Number(raw) : DEFAULT_MONGODB_MAX_POOL_SIZE;

  if (
    !Number.isSafeInteger(maxPoolSize) ||
    maxPoolSize < 1 ||
    maxPoolSize > MAX_MONGODB_MAX_POOL_SIZE
  ) {
    throw new Error(
      `MONGODB_MAX_POOL_SIZE must be an integer between 1 and ${MAX_MONGODB_MAX_POOL_SIZE}.`
    );
  }

  return {
    maxPoolSize,
    maxConnecting: Math.min(4, maxPoolSize),
    // Fail requests waiting for a saturated pool instead of queueing indefinitely.
    waitQueueTimeoutMS: 2_000,
    maxIdleTimeMS: 60_000
  };
}
