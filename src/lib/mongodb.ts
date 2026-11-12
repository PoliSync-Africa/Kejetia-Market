import { MongoClient, type Db } from "mongodb";

const mfaStagingUri = process.env.MFA_STAGING_MONGODB_URI?.trim() || "";
const isDedicatedMfaStagingService = process.env.RENDER === "true" && process.env.RENDER_SERVICE_ID === "srv-dbkgdpt9el5s73ei5olg";

const usesMfaStagingDatabase = isDedicatedMfaStagingService || Boolean(mfaStagingUri);
const uri = isDedicatedMfaStagingService ? (mfaStagingUri || undefined) : mfaStagingUri || process.env.MONGODB_URI;
const dbName = usesMfaStagingDatabase ? "kejetia_mfa_staging" : process.env.MONGODB_DB || "kejetia_market";

function assertMfaStagingUri(value: string) {
  try {
    const parsed = new URL(value);
    const databaseName = decodeURIComponent(parsed.pathname.replace(/^\/+/, ""));
    if (
      !["mongodb:", "mongodb+srv:"].includes(parsed.protocol) ||
      databaseName !== "kejetia_mfa_staging" ||
      parsed.hostname.toLowerCase() !== "mfastaging.yxcqvh9.mongodb.net"
    ) {
      throw new Error("Invalid staging database target.");
    }
  } catch {
    throw new Error("MFA_STAGING_MONGODB_URI must target the dedicated MFA staging cluster and kejetia_mfa_staging database.");
  }
}


if (!uri && process.env.NODE_ENV === "production") {
  // Defer the error until a database operation is requested, so health and
  // non-database pages can still expose a useful service status.
}

type MongoCache = { client: MongoClient | null; promise: Promise<MongoClient> | null };

declare global {
  var __kejetiaMongo: MongoCache | undefined;
}

const cache = global.__kejetiaMongo ?? { client: null, promise: null };
global.__kejetiaMongo = cache;

export async function getMongoClient(): Promise<MongoClient> {
  if (isDedicatedMfaStagingService && !mfaStagingUri) {
    throw new Error("MFA_STAGING_MONGODB_URI must be configured on the Super Admin staging service.");
  }
  if (mfaStagingUri) assertMfaStagingUri(mfaStagingUri);
  if (!uri) throw new Error("Database is not configured. Set MONGODB_URI in the server environment.");
  if (cache.client) return cache.client;
  if (!cache.promise) {
    cache.promise = new MongoClient(uri, {
      maxPoolSize: 10,
      serverSelectionTimeoutMS: 8000,
      appName: usesMfaStagingDatabase ? "KejetiaMarket-MFA-Staging" : "KejetiaMarket"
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
