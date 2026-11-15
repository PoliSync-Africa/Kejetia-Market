import { redirect } from "next/navigation";
import { getCurrentSuperAdmin } from "@/lib/super-admin-auth";
import SuperAdminAnalyticsCentre from "@/components/SuperAdminAnalyticsCentre";
import Link from "next/link";
import { ArrowLeft } from "lucide-react";

export const dynamic = "force-dynamic";

export default async function SuperAdminAnalyticsPage() {
  const admin = await getCurrentSuperAdmin();
  if (!admin) redirect("/super-admin/login");
  return <>
    <div className="app-shell" style={{ paddingTop: 18 }}>
      <Link href="/super-admin" className="back-link"><ArrowLeft size={16}/> Back to Super Admin dashboard</Link>
    </div>
    <SuperAdminAnalyticsCentre />
  </>;
}
