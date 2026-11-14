const PAYSTACK_API_ORIGIN = "https://api.paystack.co";
const LOCAL_TEST_HOSTS = new Set(["127.0.0.1", "localhost", "[::1]"]);

/**
 * Resolve a Paystack API endpoint. Production always uses Paystack's official
 * origin. A local mock is available only when explicitly enabled in a non-
 * production process and only on loopback, for isolated automated integration tests.
 */
export function getPaystackApiUrl(path) {
  if (typeof path !== "string" || !path.startsWith("/") || path.startsWith("//")) {
    throw new TypeError("Paystack API paths must be absolute paths on the provider origin.");
  }

  if (
    process.env.NODE_ENV !== "production" &&
    process.env.KEJETIA_TEST_PAYSTACK_MOCK_ENABLED === "true"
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
