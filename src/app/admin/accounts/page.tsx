import AdminWorkspaceBrand from "@/components/AdminWorkspaceBrand";
import Link from "next/link";
import { redirect } from "next/navigation";
import { ArrowLeft, ShieldCheck } from "lucide-react";
import { getCurrentSuperAdmin } from "@/lib/super-admin-auth";
import SellerApplicationReview from "@/components/SellerApplicationReview";

export const dynamic = "force-dynamic";

export default async function SellerApplicationsAdminPage() {
  const user = await getCurrentSuperAdmin();
  if (!user) redirect("/super-admin/login");
  if (false) redirect("/account");

  return (
    <main className="app-page">
      <div className="app-shell">
        <AdminWorkspaceBrand />
        <Link href="/super-admin" className="back-link"><ArrowLeft size={16} /> Super Admin dashboard</Link>
        <div className="page-title">
          <div>
            <span className="section-kicker">SUPER ADMIN / MARKETPLACE ACCOUNTS</span>
            <h1>Seller applications</h1>
            <p>Review seller onboarding applications and decide whether to enable seller access.</p>
          </div>
          <span className="account-role"><ShieldCheck size={15} /> Super Admin only</span>
        </div>
        <SellerApplicationReview />
      </div>
    </main>
  );
}
