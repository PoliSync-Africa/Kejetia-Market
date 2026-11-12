import { MongoClient, type Db } from "mongodb";

const mfaStagingUri = process.env.MFA_STAGING_MONGODB_URI?.trim() || "";
const usesMfaStagingDatabase = Boolean(mfaStagingUri) && process.env.SUPER_ADMIN_MFA_STAGING_MODE === "true";
const uri = usesMfaStagingDatabase ? mfaStagingUri : process.env.MONGODB_URI;
const dbName = usesMfaStagingDatabase ? "kejetia_mfa_staging" : process.env.MONGODB_DB || "kejetia_market";

function assertMfaStagingUri(value: string) {
  try {
    const parsed = new URL(value);
    const databaseName = decodeURIComponent(parsed.pathname.replace(/^\\/+/, ""));
    if (!["mongodb:", "mongodb+srv:"].includes(parsed.protocol) || databaseName !== "kejetia_mfa_staging") {
      throw new Error("Invalid staging database target.");
    }
  } catch {
    throw new Error("MFA_STAGING_MONGODB_URI must target kejetia_mfa_staging.");
  }
}

// Render sets NODE_ENV=production for preview/staging services too. Only treat
// a production runtime as the live production deployment when it is not an
// explicitly identified non-main Render branch. Unknown production runtimes
// fail closed, so the staging-only database mode cannot be enabled there.
const isExplicitNonProductionRenderBranch =
  Boolean(process.env.RENDER_SERVICE_ID) &&
  Boolean(process.env.RENDER_GIT_BRANCH) &&
  process.env.RENDER_GIT_BRANCH !== "main";
const isProductionDeployment =
  process.env.NODE_ENV === "production" && !isExplicitNonProductionRenderBranch;

if (usesMfaStagingDatabase && isProductionDeployment) {
  throw new Error("MFA staging database mode is only allowed on an explicitly identified non-main Render branch. Set SUPER_ADMIN_MFA_STAGING_MODE=false for production.");
}

if (usesMfaStagingDatabase) assertMfaStagingUri(mfaStagingUri);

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
