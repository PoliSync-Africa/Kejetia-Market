const PRIVATE_PREFIXES = [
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
  "/profile",
  "/settings",
];

/**
 * Reduce a public pathname to a safe, query-free analytics dimension.
 * No query strings, fragments, raw visitor IDs, or sensitive workspace routes are accepted.
 */
export function normalizeTrackedPublicPath(input: string): string | null {
  if (
    typeof input !== "string" ||
    input.length < 1 ||
    input.length > 500 ||
    !input.startsWith("/") ||
    input.startsWith("//") ||
    input.includes("?") ||
    input.includes("#") ||
    input.includes("\\") ||
    /[\u0000-\u001f\u007f]/.test(input)
  ) return null;

  const encodedSegments = input.split("/").slice(1);
  const decodedSegments: string[] = [];
  try {
    for (const segment of encodedSegments) {
      const decoded = decodeURIComponent(segment);
      if (
        decoded === "." ||
        decoded === ".." ||
        decoded.includes("/") ||
        decoded.includes("\\") ||
        /[\u0000-\u001f\u007f]/.test(decoded)
      ) return null;
      decodedSegments.push(decoded);
    }
  } catch {
    return null;
  }

  const decodedPath = "/" + decodedSegments.join("/");
  const lowerPath = decodedPath.toLocaleLowerCase("en-US");
  if (PRIVATE_PREFIXES.some(prefix => lowerPath === prefix || lowerPath.startsWith(prefix + "/"))) return null;

  const safeSegments = decodedSegments.map(segment => {
    if (!segment) return "";
    if (/^[a-f0-9]{24}$/i.test(segment) || /^[0-9a-f]{8}-[0-9a-f-]{27,}$/i.test(segment) || /^\d{7,}$/.test(segment)) {
      return ":id";
    }
    return encodeURIComponent(segment).slice(0, 120);
  });
  const normalized = "/" + safeSegments.join("/");
  return normalized.length <= 400 ? (normalized.length > 1 ? normalized.replace(/\/$/, "") : "/") : null;
}

export function isTrackablePublicPath(path: string): boolean {
  return normalizeTrackedPublicPath(path) !== null;
}

export function isAnalyticsPeriod(value: unknown): value is "daily" | "weekly" | "monthly" | "annual" {
  return value === "daily" || value === "weekly" || value === "monthly" || value === "annual";
}
