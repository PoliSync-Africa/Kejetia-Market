export type SecuritySurveillanceOriginInput = {
  requestUrl: string;
  configuredAppUrl?: string | null;
  originVerifySecret?: string | null;
  suppliedOriginVerifySecret?: string | null;
  forwardedHost?: string | null;
  forwardedProto?: string | null;
};

export type SecuritySurveillanceOriginResult = {
  allowedOrigins: Set<string>;
  invalidConfiguration: boolean;
};

/**
 * Build the allowed-origin set for privileged security-surveillance actions.
 * Forwarded host data is trusted only when the edge secret matches and the
 * forwarded host/protocol are explicitly allowlisted.
 */
export function resolveSecuritySurveillanceOrigins(
  input: SecuritySurveillanceOriginInput
): SecuritySurveillanceOriginResult {
  const allowedOrigins = new Set<string>();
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
