const PRIVATE_ROUTE_PREFIXES = [
  "/api",
  "/account",
  "/admin",
  "/super-admin",
  "/checkout",
  "/orders",
  "/cart",
  "/workspace",
  "/seller",
  "/advertiser",
  "/company",
  "/login",
  "/signin",
  "/register",
  "/password",
  "/reset-password",
  "/profile",
  "/settings",
  "/mfa",
  "/auth",
  "/email-verification",
  "/verify-email",
];

const CONTROL_CHARACTERS = /[\u0000-\u001f\u007f]/;
const IDENTIFIER_SEGMENT_PATTERNS = [
  /^[a-f0-9]{24}$/i,
  /^[a-f0-9]{8}-[a-f0-9]{4}-[1-8][a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/i,
  /^\d{6,}$/,
  /^(order|ord|user|seller|product)[-_][a-z0-9-]{16,}$/i,
];

/**
 * Returns a normalized public-only pathname suitable for analytics aggregation.
 * Rejects query strings, fragments, path traversal, encoded separators, and private workspaces.
 */
export function normalizeAnalyticsPublicPath(value: unknown): string | null {
  if (
    typeof value !== "string" ||
    value.length < 1 ||
    value.length > 500 ||
    !value.startsWith("/") ||
    value.startsWith("//") ||
    value.includes("//") ||
    value.includes("?") ||
    value.includes("#") ||
    value.includes("\\") ||
    CONTROL_CHARACTERS.test(value)
  ) return null;

  const rawSegments = value.split("/").slice(1);
  const decodedSegments: string[] = [];
  try {
    for (const segment of rawSegments) {
      const decoded = decodeURIComponent(segment);
      if (
        decoded === "." ||
        decoded === ".." ||
        decoded.includes("/") ||
        decoded.includes("\\") ||
        CONTROL_CHARACTERS.test(decoded)
      ) return null;
      decodedSegments.push(decoded);
    }
  } catch {
    return null;
  }

  const decodedPath = "/" + decodedSegments.join("/");
  const lowerPath = decodedPath.toLocaleLowerCase("en-US");
  if (PRIVATE_ROUTE_PREFIXES.some(prefix => lowerPath === prefix || lowerPath.startsWith(prefix + "/"))) return null;

  const normalizedSegments: string[] = [];
  for (const segment of decodedSegments) {
    if (!segment) {
      normalizedSegments.push("");
      continue;
    }
    // Preserve canonical placeholders so repeated normalization is idempotent.
    if (segment === ":id") {
      normalizedSegments.push(":id");
      continue;
    }
    if (IDENTIFIER_SEGMENT_PATTERNS.some(pattern => pattern.test(segment))) {
      normalizedSegments.push(":id");
      continue;
    }
    try {
      normalizedSegments.push(encodeURIComponent(segment).slice(0, 100));
    } catch {
      // Lone UTF-16 surrogates are not valid URI components; reject malformed paths.
      return null;
    }
  }
  const normalized = "/" + normalizedSegments.join("/");
  if (normalized.length > 400) return null;
  return normalized.length > 1 ? normalized.replace(/\/$/, "") : "/";
}

export function isAnalyticsPublicPath(value: unknown): boolean {
  return normalizeAnalyticsPublicPath(value) !== null;
}
