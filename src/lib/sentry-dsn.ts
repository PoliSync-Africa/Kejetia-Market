/**
 * Resolve the Sentry project DSN without exposing server-only credentials.
 * A missing DSN disables Sentry delivery silently in the SDK, so production
 * must emit an actionable diagnostic rather than appearing fully configured.
 */
export function resolveSentryDsn(publicDsn?: string, serverDsn?: string): string | undefined {
  const dsn = serverDsn?.trim() || publicDsn?.trim();
  if (!dsn && process.env.NODE_ENV === "production") {
    console.error(
      "[Sentry] Event reporting is disabled: configure NEXT_PUBLIC_SENTRY_DSN in the build environment. " +
      "For server-only override, configure SENTRY_DSN as well.",
    );
  }
  return dsn || undefined;
}
