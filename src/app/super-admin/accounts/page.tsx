import { redirect } from "next/navigation";
import { getCurrentSuperAdmin } from "@/lib/super-admin-auth";
import AccountsGovernanceClient from "./AccountsGovernanceClient";

export const dynamic = "force-dynamic";

export default async function SuperAdminAccountsPage() {
  const admin = await getCurrentSuperAdmin();
  if (!admin) redirect("/super-admin/login");
  return <AccountsGovernanceClient />;
}
