import { redirect } from "next/navigation";
import { getCurrentSuperAdmin } from "@/lib/super-admin-auth";
import SuperAdminSecuritySurveillance from "@/components/SuperAdminSecuritySurveillance";

export const dynamic = "force-dynamic";

export default async function SuperAdminSecuritySurveillancePage() {
  const admin = await getCurrentSuperAdmin({ requireRecentMfa: true });
  if (!admin) redirect("/super-admin/step-up");
  return <SuperAdminSecuritySurveillance />;
}
