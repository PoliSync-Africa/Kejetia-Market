import { redirect } from "next/navigation";
import { getCurrentSuperAdmin } from "@/lib/super-admin-auth";

export const dynamic = "force-dynamic";

export default async function PaymentExpiryReviewPage() {
  const session = await getCurrentSuperAdmin();
  if (!session) redirect("/super-admin/login");
  const recentMfa = await getCurrentSuperAdmin({ requireRecentMfa: true });
  if (!recentMfa) redirect("/super-admin/step-up?next=%2Fsuper-admin%2Fpayment-expiry-review");
  const { default: PaymentExpiryReviewPanel } = await import("./PaymentExpiryReviewPanel");
  return <PaymentExpiryReviewPanel />;
}
