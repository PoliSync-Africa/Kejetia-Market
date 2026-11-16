import Link from "next/link";
import { redirect } from "next/navigation";
import { ArrowLeft } from "lucide-react";
import { getCurrentSuperAdmin } from "@/lib/super-admin-auth";
import SuperAdminFraudIntelligence from "@/components/SuperAdminFraudIntelligence";

export const dynamic = "force-dynamic";

export default async function SuperAdminFraudIntelligencePage() {
  const admin = await getCurrentSuperAdmin();
  if (!admin) redirect("/super-admin/login");
  return <main className="app-page admin-dashboard-orange"><div className="app-shell" style={{ paddingTop: 18 }}>
    <Link href="/super-admin" className="back-link"><ArrowLeft size={16} /> Back to Super Admin dashboard</Link>
    <SuperAdminFraudIntelligence />
  </div></main>;
}
