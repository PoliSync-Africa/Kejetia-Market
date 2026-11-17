/**
 * @typedef {Object} SecuritySurveillanceOriginInput
 * @property {string} requestUrl
 * @property {string|null|undefined} [configuredAppUrl]
 * @property {string|null|undefined} [originVerifySecret]
 * @property {string|null|undefined} [suppliedOriginVerifySecret]
 * @property {string|null|undefined} [forwardedHost]
 * @property {string|null|undefined} [forwardedProto]
 */

/**
 * @typedef {Object} SecuritySurveillanceOriginResult
 * @property {Set<string>} allowedOrigins
 * @property {boolean} invalidConfiguration
 */

/**
 * Build the allowed-origin set for privileged security-surveillance actions.
 * Forwarded host data is trusted only when the edge secret matches and the
 * forwarded host/protocol are explicitly allowlisted.
 * @param {SecuritySurveillanceOriginInput} input
 * @returns {SecuritySurveillanceOriginResult}
 */
export function resolveSecuritySurveillanceOrigins(input) {
  const allowedOrigins = new Set();
  const configuredAppUrl = input.configuredAppUrl?.trim();

  if (configuredAppUrl) {
    try {
      allowedOrigins.add(new URL(configuredAppUrl).origin);
    } catch {
      return { allowedOrigins, invalidConfiguration: true };
    }
  }

  const forwardedHost = input.forwardedHost?.trim().toLowerCase();
  const forwardedProto = input.forwardedProto?.trim().toLowerCase();
  const allowedPublicHosts = new Set([
    "kejetiaonlinemall.com",
    "www.kejetiaonlinemall.com"
  ]);
  const forwardedOrigin =
    input.originVerifySecret &&
    input.suppliedOriginVerifySecret === input.originVerifySecret &&
    forwardedHost &&
    allowedPublicHosts.has(forwardedHost) &&
    forwardedProto === "https"
      ? `https://${forwardedHost}`
      : null;

  if (forwardedOrigin) allowedOrigins.add(forwardedOrigin);
  if (allowedOrigins.size === 0) allowedOrigins.add(new URL(input.requestUrl).origin);

  return { allowedOrigins, invalidConfiguration: false };
}

/**
 * Validate an Origin header against the resolved allowlist.
 * State-changing security actions must not proceed when Origin is absent,
 * malformed, non-canonical, non-HTTP(S), or outside the allowlist.
 * @param {string|null|undefined} requestOrigin
 * @param {Set<string>} allowedOrigins
 * @returns {boolean}
 */
export function isAllowedSecuritySurveillanceOrigin(requestOrigin, allowedOrigins) {
  if (typeof requestOrigin !== "string" || requestOrigin.length === 0) return false;
  try {
    const parsedOrigin = new URL(requestOrigin);
    if (
      parsedOrigin.origin !== requestOrigin ||
      (parsedOrigin.protocol !== "https:" && parsedOrigin.protocol !== "http:")
    ) {
      return false;
    }
    return allowedOrigins.has(requestOrigin);
  } catch {
    return false;
  }
}
