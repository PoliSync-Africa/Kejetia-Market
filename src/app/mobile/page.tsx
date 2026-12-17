import type { Metadata } from "next";
import { connection } from "next/server";
import { redirect } from "next/navigation";
import { getCurrentSuperAdmin } from "@/lib/super-admin-auth";
import HomePageClient from "../HomePageClient";
export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Mobile marketplace", description: "Browse current Kejetia listings, contact vendors and use the existing account and seller services." };
export default async function MobileHomePage() {
  await connection();
  // Same privileged-session boundary as the existing homepage; no new account system.
  if (await getCurrentSuperAdmin()) redirect("/super-admin");
  return <HomePageClient mobileLayout />;
}
