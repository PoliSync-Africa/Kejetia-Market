import { createHash, timingSafeEqual } from "node:crypto";

/**
 * Validate a one-shot migration trigger using fixed-length digests so the
 * comparison itself does not reveal bearer-token length or prefix matches.
 */
export function isSellerStoreNameMigrationAuthorized(
  authorizationHeader: string | null,
  expectedToken: string | undefined,
): boolean {
  if (!expectedToken || expectedToken.length < 32) return false;
  if (!authorizationHeader || !authorizationHeader.startsWith("Bearer ")) return false;

  const providedToken = authorizationHeader.slice("Bearer ".length);
  if (!providedToken) return false;

  const providedDigest = createHash("sha256").update(providedToken).digest();
  const expectedDigest = createHash("sha256").update(expectedToken).digest();
  return timingSafeEqual(providedDigest, expectedDigest);
}
