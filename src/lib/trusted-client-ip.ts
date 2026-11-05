import { isIP } from "node:net";

/**
 * Trust only the visitor IP header supplied by the Cloudflare edge.
 * Do not use caller-controlled X-Forwarded-For or X-Real-IP values.
 */
export function getTrustedClientIp(request: Request): string | null {
  const candidate = request.headers.get("cf-connecting-ip")?.trim();
  return candidate && isIP(candidate) !== 0 ? candidate : null;
}
