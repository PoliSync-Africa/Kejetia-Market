/**
 * Push notification settings are currently exposed only on the storefront homepage.
 * Keep their initialization scoped to that route to avoid unnecessary work and API
 * requests during navigation across the rest of the application.
 */
export function shouldInitializePushNotifications(pathname: string): boolean {
  return pathname === "/";
}
