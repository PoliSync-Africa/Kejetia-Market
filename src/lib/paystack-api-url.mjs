const PAYSTACK_API_ORIGIN = "https://api.paystack.co";
const LOCAL_TEST_HOSTS = new Set(["127.0.0.1", "localhost", "[::1]"]);
const SYNTHETIC_PAYSTACK_KEY = "kejetia-e2e-not-a-real-secret";
const ISOLATED_TEST_DATABASES = new Set([
  "kejetia_shopping_journey_test",
  "kejetia_vendor_subscription_test",
]);

function isExplicitIsolatedProductionTest() {
  if (
    process.env.KEJETIA_TEST_PAYSTACK_MOCK_ENABLED !== "true" ||
    process.env.PAYSTACK_SECRET_KEY !== SYNTHETIC_PAYSTACK_KEY ||
    !ISOLATED_TEST_DATABASES.has(process.env.MONGODB_DB || "")
  ) {
    return false;
  }

  try {
    const databaseUrl = new URL(process.env.MONGODB_URI || "");
    return (
      ["127.0.0.1", "localhost", "[::1]"].includes(databaseUrl.hostname.toLowerCase()) &&
      (databaseUrl.protocol === "mongodb:" || databaseUrl.protocol === "mongodb+srv:") &&
      !databaseUrl.username &&
      !databaseUrl.password
    );
  } catch {
    return false;
  }
}

/**
 * Resolve a Paystack API endpoint. Production defaults to Paystack's official
 * origin. The only production exception is the tightly gated synthetic E2E
 * harnesses, which requires a fake key, a disposable loopback database, and a
 * loopback-only mock URL.
 */
export function getPaystackApiUrl(path) {
  if (typeof path !== "string" || !path.startsWith("/") || path.startsWith("//")) {
    throw new TypeError("Paystack API paths must be absolute paths on the provider origin.");
  }

  // Production builds may use the local mock only in the fully isolated E2E
  // harness: exact synthetic key + disposable loopback MongoDB + explicit flag.
  // Every other production configuration is pinned to Paystack's official API.
  if (
    process.env.KEJETIA_TEST_PAYSTACK_MOCK_ENABLED === "true" &&
    (process.env.NODE_ENV !== "production" || isExplicitIsolatedProductionTest())
  ) {
    const configured = process.env.KEJETIA_TEST_PAYSTACK_MOCK_URL;
    if (!configured) throw new Error("Local Paystack mock is enabled without a URL.");

    let mockUrl;
    try {
      mockUrl = new URL(configured);
    } catch {
      throw new Error("Local Paystack mock URL is invalid.");
    }

    const hostname = mockUrl.hostname.toLowerCase();
    if (
      mockUrl.protocol !== "http:" ||
      !LOCAL_TEST_HOSTS.has(hostname) ||
      mockUrl.username ||
      mockUrl.password ||
      mockUrl.search ||
      mockUrl.hash ||
      (mockUrl.pathname !== "/" && mockUrl.pathname !== "")
    ) {
      throw new Error("Paystack test mock must be an HTTP loopback origin without credentials or a path.");
    }
    return new URL(path.slice(1), mockUrl.origin + "/").toString();
  }

  return new URL(path.slice(1), PAYSTACK_API_ORIGIN + "/").toString();
}
