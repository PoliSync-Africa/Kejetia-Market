import { redirect } from "next/navigation";
import { getCurrentSuperAdmin } from "@/lib/super-admin-auth";
import JobsModerationClient from "./JobsModerationClient";
import "./jobs-admin.css";

export const dynamic = "force-dynamic";

export default async function SuperAdminJobsPage() {
  const admin = await getCurrentSuperAdmin();
  if (!admin) redirect("/super-admin/login");
  return <JobsModerationClient />;
}
