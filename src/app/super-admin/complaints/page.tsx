import { redirect } from "next/navigation";
import { getCurrentSuperAdmin } from "@/lib/super-admin-auth";
import ComplaintsQueueClient from "./ComplaintsQueueClient";

export const dynamic = "force-dynamic";

export default async function SuperAdminComplaintsPage() {
  const admin = await getCurrentSuperAdmin();
  if (!admin) redirect("/super-admin/login");
  return <ComplaintsQueueClient />;
}
