import { redirect } from "next/navigation";
import { getCurrentSuperAdmin } from "@/lib/super-admin-auth";
import SuperAdminAnalyticsCentre from "@/components/SuperAdminAnalyticsCentre";
import Link from "next/link";
import { ArrowLeft } from "lucide-react";

export const dynamic = "force-dynamic";

export default async function SuperAdminAnalyticsPage() {
  const admin = await getCurrentSuperAdmin();
  if (!admin) redirect("/super-admin/login");
  const recentMfa = await getCurrentSuperAdmin({ requireRecentMfa: true });
  if (!recentMfa) redirect("/super-admin/step-up?next=%2Fsuper-admin%2Fanalytics");
  return <>
    <div className="app-shell" style={{ paddingTop: 18 }}>
      <Link href="/super-admin" className="back-link"><ArrowLeft size={16}/> Back to Super Admin dashboard</Link>
    </div>
    <SuperAdminAnalyticsCentre />
  </>;
}
