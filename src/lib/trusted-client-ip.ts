import { isIP } from "node:net";

/**
 * Render documents that all public inbound traffic passes through Cloudflare.
 * Cloudflare supplies CF-Connecting-IP with the visitor address; unlike
 * X-Forwarded-For, this header is set by the edge rather than selected from a
 * caller-controlled address chain.
 *
 * Do not fall back to X-Forwarded-For or X-Real-IP: if the expected header is
 * missing or malformed, callers use the shared "unknown" rate-limit bucket.
 */
export function getTrustedClientIp(request: Request): string | null {
  const candidate = request.headers.get("cf-connecting-ip")?.trim();
  return candidate && isIP(candidate) !== 0 ? candidate : null;
}
