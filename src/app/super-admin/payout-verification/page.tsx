import { redirect } from "next/navigation";
import { getCurrentSuperAdmin } from "@/lib/super-admin-auth";

export const dynamic = "force-dynamic";

export default async function SuperAdminPayoutVerificationPage() {
  const session = await getCurrentSuperAdmin();
  if (!session) redirect("/super-admin/login");

  const recentMfa = await getCurrentSuperAdmin({ requireRecentMfa: true });
  if (!recentMfa) redirect("/super-admin/step-up?next=%2Fsuper-admin%2Fpayout-verification");

  const { default: PayoutVerificationPanel } = await import("./PayoutVerificationPanel");
  return <PayoutVerificationPanel />;
}
