import { redirect } from "next/navigation";
import { getCurrentSuperAdmin } from "@/lib/super-admin-auth";
import AnalyticsIntelligenceCentre from "./AnalyticsIntelligenceCentre";

export const dynamic = "force-dynamic";

export default async function SuperAdminAnalyticsPage() {
  const admin = await getCurrentSuperAdmin();
  if (!admin) redirect("/super-admin/login");

  const recentMfa = await getCurrentSuperAdmin({ requireRecentMfa: true });
  if (!recentMfa) redirect("/super-admin/step-up?next=%2Fsuper-admin%2Fanalytics");

  return <AnalyticsIntelligenceCentre />;
}
