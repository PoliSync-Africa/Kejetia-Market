export const DEFAULT_MONGODB_MAX_POOL_SIZE = 10;
export const MAX_MONGODB_MAX_POOL_SIZE = 100;

export type MongoPoolOptions = {
  maxPoolSize: number;
  maxConnecting: number;
  waitQueueTimeoutMS: number;
  maxIdleTimeMS: number;
};

/**
 * Budget the per-process MongoDB pool against the database tier and the
 * maximum number of application instances. Pool connections are database
 * sockets, not user slots. Do not increase this value without checking the
 * Atlas connection budget, Render instance count, and expected worker usage.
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
    // Apply backpressure when the pool is saturated; do not queue indefinitely.
    waitQueueTimeoutMS: 2_000,
    maxIdleTimeMS: 60_000
  };
}
