const allowedStepUpReturnPaths = new Set([
  "/super-admin/delivery-tracking",
  "/super-admin/payout-verification",
  "/super-admin/analytics",
  "/super-admin/payment-expiry-review",
  "/super-admin/security-surveillance",
]);

/**
 * Allows only explicitly supported destinations after a successful Super Admin step-up.
 * Keeping this list exact prevents return parameters from navigating to arbitrary app paths.
 */
export function isAllowedSuperAdminStepUpReturnPath(path: string): boolean {
  return allowedStepUpReturnPaths.has(path);
}
