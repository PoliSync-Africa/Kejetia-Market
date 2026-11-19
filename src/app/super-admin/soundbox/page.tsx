import { redirect } from "next/navigation";
import { getCurrentSuperAdmin } from "@/lib/super-admin-auth";
import SuperAdminSoundboxClient from "./SuperAdminSoundboxClient";

export const dynamic = "force-dynamic";

export default async function SuperAdminSoundboxPage() {
  if (!await getCurrentSuperAdmin()) redirect("/super-admin/login");
  return <SuperAdminSoundboxClient />;
}
