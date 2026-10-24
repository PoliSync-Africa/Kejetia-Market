import { MongoClient, type Db } from "mongodb";

const uri = process.env.MONGODB_URI;
const dbName = process.env.MONGODB_DB || "kejetia_market";

if (!uri && process.env.NODE_ENV === "production") {
  // Defer the error until a database operation is requested, so health and
  // non-database pages can still expose a useful service status.
}

type MongoCache = { client: MongoClient | null; promise: Promise<MongoClient> | null };

declare global {
  // eslint-disable-next-line no-var
  var __kejetiaMongo: MongoCache | undefined;
}

const cache = global.__kejetiaMongo ?? { client: null, promise: null };
global.__kejetiaMongo = cache;

export async function getMongoClient(): Promise<MongoClient> {
  if (!uri) throw new Error("Database is not configured. Set MONGODB_URI in the server environment.");
  if (cache.client) return cache.client;
  if (!cache.promise) {
    cache.promise = new MongoClient(uri, {
      maxPoolSize: 10,
      serverSelectionTimeoutMS: 8000,
      appName: "KejetiaMarket"
    }).connect();
  }
  try {
    cache.client = await cache.promise;
    return cache.client;
  } catch (error) {
    cache.promise = null;
    throw error;
  }
}

export async function getDatabase(): Promise<Db> {
  return (await getMongoClient()).db(dbName);
}
