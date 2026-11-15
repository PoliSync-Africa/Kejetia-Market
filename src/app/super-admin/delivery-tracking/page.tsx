import { redirect } from "next/navigation";
import { getCurrentSuperAdmin } from "@/lib/super-admin-auth";
import DeliveryTrackingPanel from "./DeliveryTrackingPanel";

export const dynamic = "force-dynamic";

export default async function SuperAdminDeliveryTrackingPage() {
  const session = await getCurrentSuperAdmin();
  if (!session) redirect("/super-admin/login");

  const recentMfa = await getCurrentSuperAdmin({ requireRecentMfa: true });
  if (!recentMfa) redirect("/super-admin/step-up");

  return <DeliveryTrackingPanel />;
}
