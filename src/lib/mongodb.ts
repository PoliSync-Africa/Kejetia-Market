import { MongoClient, type Db } from "mongodb";
import { getMongoPoolOptions } from "@/lib/mongodb-pool-config";

const mfaStagingUri = process.env.MFA_STAGING_MONGODB_URI?.trim() || "";
const mfaStagingModeEnabled = process.env.SUPER_ADMIN_MFA_STAGING_MODE === "true";
const renderServiceId = process.env.RENDER_SERVICE_ID?.trim() || "";
const renderGitBranch = process.env.RENDER_GIT_BRANCH?.trim() || "";
const isExplicitNonProductionRenderBranch =
  Boolean(renderServiceId) &&
  Boolean(renderGitBranch) &&
  renderGitBranch !== "main";
const isUnidentifiedRenderBranch = Boolean(renderServiceId) && !renderGitBranch;
const isProductionDeployment =
  process.env.NODE_ENV === "production" && !isExplicitNonProductionRenderBranch;

function assertMfaStagingUri(value: string) {
  try {
    const parsed = new URL(value);
    const databaseName = decodeURIComponent(parsed.pathname.split("/").filter(Boolean).join("/"));
    if (!["mongodb:", "mongodb+srv:"].includes(parsed.protocol) || databaseName !== "kejetia_mfa_staging") {
      throw new Error("Invalid staging database target.");
    }
  } catch {
    throw new Error("MFA_STAGING_MONGODB_URI must target kejetia_mfa_staging.");
  }
}

// Never let a Render preview silently fall back to MONGODB_URI: that variable
// may point at production if a preview service is misconfigured. Every
// explicitly identified non-main Render branch must opt into the dedicated
// staging mode and provide a URI whose database path is kejetia_mfa_staging.
if (isUnidentifiedRenderBranch && process.env.NODE_ENV === "production") {
  throw new Error("Cannot determine the Render branch for this production-mode service. Refusing to select a database.");
}

if (isExplicitNonProductionRenderBranch) {
  if (!mfaStagingModeEnabled) {
    throw new Error("Non-main Render branches must set SUPER_ADMIN_MFA_STAGING_MODE=true. Refusing to fall back to MONGODB_URI.");
  }
  if (!mfaStagingUri) {
    throw new Error("Non-main Render branches must configure MFA_STAGING_MONGODB_URI. Refusing to fall back to MONGODB_URI.");
  }
}

if (mfaStagingModeEnabled && isProductionDeployment) {
  throw new Error("MFA staging database mode is only allowed on an explicitly identified non-main Render branch. Set SUPER_ADMIN_MFA_STAGING_MODE=false for production.");
}

if (mfaStagingModeEnabled) assertMfaStagingUri(mfaStagingUri);

const usesMfaStagingDatabase = mfaStagingModeEnabled;
const uri = usesMfaStagingDatabase ? mfaStagingUri : process.env.MONGODB_URI;
const dbName = usesMfaStagingDatabase ? "kejetia_mfa_staging" : process.env.MONGODB_DB || "KejetiaMarket";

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
      ...getMongoPoolOptions(),
      serverSelectionTimeoutMS: 8_000,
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
