"use client";

import dynamic from "next/dynamic";
import { usePathname } from "next/navigation";

// Keep internal-workspace UI out of the storefront's initial client bundle.
// The homepage already provides its own account and navigation controls.
const GlobalWorkspaceMenu = dynamic(() => import("./GlobalWorkspaceMenu"));
const VisitorSignInPrompt = dynamic(() => import("./VisitorSignInPrompt"));

export default function RouteAwareWorkspaceUi() {
  const pathname = usePathname();

  if (pathname === "/") return null;

  return (
    <>
      <GlobalWorkspaceMenu />
      <VisitorSignInPrompt />
    </>
  );
}
