import { getCurrentUser, hasPermission, type StaffPermission } from "@/lib/auth";
import { getCurrentSuperAdmin } from "@/lib/super-admin-auth";

export type AdminPanelViewer =
  | { kind: "super-admin"; id: string }
  | { kind: "staff"; id: string }
  | { kind: "mfa-required"; id: string };

/**
 * Read-only admin panels may be viewed by an explicitly permissioned staff
 * account or by a Super Admin with a fresh step-up check. Mutations must still
 * call getCurrentSuperAdmin({ requireRecentMfa: true }) directly.
 */
export async function getCurrentAdminPanelViewer(permission: StaffPermission): Promise<AdminPanelViewer | null> {
  const freshSuperAdmin = await getCurrentSuperAdmin({ requireRecentMfa: true });
  if (freshSuperAdmin) return { kind: "super-admin", id: freshSuperAdmin._id };

  // Distinguish an expired step-up check from a missing Super Admin session so
  // the UI can direct the former to the dedicated verification screen.
  const superAdminSession = await getCurrentSuperAdmin();
  if (superAdminSession) return { kind: "mfa-required", id: superAdminSession._id };

  const user = await getCurrentUser();
  if (hasPermission(user, permission) && user) {
    return { kind: "staff", id: user._id.toString() };
  }
  return null;
}
