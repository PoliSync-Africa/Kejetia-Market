import { redirect } from "next/navigation";
import { getCurrentSuperAdmin } from "@/lib/super-admin-auth";
import SystemHealthClient from "./SystemHealthClient";

export const dynamic = "force-dynamic";

export default async function SuperAdminSystemHealthPage() {
  const superAdmin = await getCurrentSuperAdmin();
  if (!superAdmin) redirect("/super-admin/login");

  return <SystemHealthClient />;
}
