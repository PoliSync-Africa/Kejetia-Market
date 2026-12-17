import type { Metadata } from "next";
import AccountPage from "../../account/page";
export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Mobile account", description: "Sign in to your existing Kejetia account and manage your profile." };
export default function MobileAccountPage() { return <AccountPage />; }
