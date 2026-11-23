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
export function resolveSecuritySurveillanceOrigins(
  input: SecuritySurveillanceOriginInput
): SecuritySurveillanceOriginResult;

export function isAllowedSecuritySurveillanceOrigin(
  requestOrigin: string | null | undefined,
  allowedOrigins: Set<string>
): boolean;
