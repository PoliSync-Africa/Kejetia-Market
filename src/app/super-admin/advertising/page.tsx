import { redirect } from "next/navigation";
import { getCurrentSuperAdmin } from "@/lib/super-admin-auth";
import AdvertisingControlCentre from "./AdvertisingControlCentre";

export const dynamic = "force-dynamic";

export default async function SuperAdminAdvertisingPage() {
  const superAdmin = await getCurrentSuperAdmin({ requireRecentMfa: true });
  if (!superAdmin) redirect("/super-admin/step-up");
  return <AdvertisingControlCentre />;
}
