import { isIP } from "node:net";

/**
 * Render's public ingress is behind a fixed three-hop proxy chain.
 * X-Forwarded-For can contain client-supplied values on its left; select
 * only the address at the configured trusted-proxy boundary, never the
 * leftmost value and never the independently supplied X-Real-IP header.
 *
 * If the expected chain is absent or malformed, return null so callers can
 * use a shared "unknown" rate-limit bucket rather than disabling IP limits.
 */
const TRUSTED_PROXY_HOPS = 3;

export function getTrustedClientIp(request: Request): string | null {
  const forwardedFor = request.headers.get("x-forwarded-for");
  if (!forwardedFor) return null;

  const addresses = forwardedFor.split(",").map((value) => value.trim());
  const clientIndex = addresses.length - TRUSTED_PROXY_HOPS;
  if (clientIndex < 0) return null;

  const candidate = addresses[clientIndex];
  return candidate && isIP(candidate) !== 0 ? candidate : null;
}
