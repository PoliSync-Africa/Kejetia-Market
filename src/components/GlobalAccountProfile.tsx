"use client";

import { usePathname } from "next/navigation";
import AccountProfileSwitcher from "@/components/AccountProfileSwitcher";

export default function GlobalAccountProfile() {
  const pathname = usePathname();

  // The storefront header already renders the profile switcher itself.
  // Avoid showing a second copy on the home page.
  if (pathname === "/") return null;

  return <div className="global-account-profile"><AccountProfileSwitcher /></div>;
}
