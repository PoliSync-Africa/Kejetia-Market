"use client";

import dynamic from "next/dynamic";
import { useEffect, useState } from "react";
import { usePathname } from "next/navigation";

// Keep internal-workspace UI out of the storefront's initial client bundle.
// The homepage already provides its own account and navigation controls.
const GlobalWorkspaceMenu = dynamic(() => import("./GlobalWorkspaceMenu"));
const VisitorSignInPrompt = dynamic(() => import("./VisitorSignInPrompt"));

type SessionState = "checking" | "signed-in" | "signed-out";
type AccessMode = "checking" | "general" | "super-admin" | "staff";

export default function RouteAwareWorkspaceUi() {
  const pathname = usePathname();
  const [sessionState, setSessionState] = useState<SessionState>("checking");
  const [accessMode, setAccessMode] = useState<AccessMode>("checking");
  const [staffPermissions, setStaffPermissions] = useState<string[]>([]);

  useEffect(() => {
    if (pathname === "/") return;
    let active = true;
    let activeRequest: Promise<void> | null = null;
    let lastRefreshAt = 0;

    async function resolveSharedSession() {
      try {
        // Both global controls share this single standard-session lookup. Only
        // the privileged session is checked separately for workspace routing.
        const [privilegedResponse, standardResponse] = await Promise.all([
          fetch("/api/super-admin/auth/me", { cache: "no-store", credentials: "same-origin" }),
          fetch("/api/auth/me", { cache: "no-store", credentials: "same-origin" }),
        ]);
        const privilegedData = privilegedResponse.ok
          ? await privilegedResponse.json().catch(() => ({}))
          : {};
        const standardData = standardResponse.ok
          ? await standardResponse.json().catch(() => ({}))
          : {};

        if (!active) return;
        setSessionState(standardResponse.ok && standardData?.authenticated === true ? "signed-in" : "signed-out");

        if (privilegedData?.authenticated === true) {
          setAccessMode("super-admin");
          setStaffPermissions([]);
          return;
        }
        const account = standardData?.user;
        if (account?.role === "staff") {
          setStaffPermissions(Array.isArray(account.staffPermissions) ? account.staffPermissions : []);
          setAccessMode("staff");
          return;
        }
        if (pathname.startsWith("/super-admin")) {
          setAccessMode("super-admin");
          setStaffPermissions([]);
          return;
        }
        if (pathname.startsWith("/admin")) {
          setAccessMode("staff");
          setStaffPermissions([]);
          return;
        }
        setAccessMode("general");
        setStaffPermissions([]);
      } catch {
        if (!active) return;
        setSessionState("checking");
        setStaffPermissions([]);
        if (pathname.startsWith("/super-admin")) setAccessMode("super-admin");
        else if (pathname.startsWith("/admin")) setAccessMode("staff");
        else setAccessMode("general");
      }
    }

    function refreshSharedSession() {
      const now = Date.now();
      if (activeRequest) return;
      // Focus and visibilitychange often fire together; a brief debounce avoids
      // issuing the same pair of session requests twice for one tab activation.
      if (now - lastRefreshAt < 500) return;
      lastRefreshAt = now;
      activeRequest = resolveSharedSession().finally(() => {
        activeRequest = null;
      });
    }

    function onVisibilityChange() {
      if (document.visibilityState === "visible") refreshSharedSession();
    }

    refreshSharedSession();
    window.addEventListener("focus", refreshSharedSession);
    window.addEventListener("pageshow", refreshSharedSession);
    document.addEventListener("visibilitychange", onVisibilityChange);
    return () => {
      active = false;
      window.removeEventListener("focus", refreshSharedSession);
      window.removeEventListener("pageshow", refreshSharedSession);
      document.removeEventListener("visibilitychange", onVisibilityChange);
    };
  }, [pathname]);

  if (pathname === "/") return null;
  return (
    <>
      <GlobalWorkspaceMenu accessMode={accessMode} staffPermissions={staffPermissions} />
      {accessMode === "general" && <VisitorSignInPrompt sessionState={sessionState} />}
    </>
  );
}
