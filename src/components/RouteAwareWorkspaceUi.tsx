"use client";

import dynamic from "next/dynamic";
import { useEffect, useState } from "react";
import { usePathname } from "next/navigation";

// Keep internal-workspace UI out of the storefront's initial client bundle.
const GlobalWorkspaceMenu = dynamic(() => import("./GlobalWorkspaceMenu"));

type AccessMode = "checking" | "general" | "super-admin" | "staff";

export default function RouteAwareWorkspaceUi() {
  const pathname = usePathname();
  const [accessMode, setAccessMode] = useState<AccessMode>("checking");
  const [staffPermissions, setStaffPermissions] = useState<string[]>([]);
  const [language, setLanguage] = useState<"en" | "tw" | "fr" | undefined>(undefined);

  useEffect(() => {
    let active = true;
    let activeRequest: Promise<void> | null = null;
    let lastRefreshAt = 0;

    // The homepage owns its visitor sign-in prompt and does not need global session checks.
    if (pathname === "/") {
      setAccessMode("general");
      setStaffPermissions([]);
      return;
    }

    async function resolveSharedSession() {
      try {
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

        if (privilegedData?.authenticated === true) {
          setAccessMode("super-admin");
          setStaffPermissions([]);
          return;
        }
        const account = standardData?.user;
        if (account?.role === "staff") {
          setStaffPermissions(Array.isArray(account.staffPermissions) ? account.staffPermissions : []);
          setLanguage(account.settings?.language === "en" || account.settings?.language === "tw" || account.settings?.language === "fr" ? account.settings.language : undefined);
          setAccessMode("staff");
          return;
        }

        // A URL is never evidence of authentication. Only a verified privileged
        // session response may activate Super Admin UI.
        setAccessMode("general");
        setStaffPermissions([]);
        setLanguage(standardData?.authenticated === true && (standardData.user?.settings?.language === "en" || standardData.user?.settings?.language === "tw" || standardData.user?.settings?.language === "fr") ? standardData.user.settings.language : undefined);
      } catch {
        if (!active) return;
        setStaffPermissions([]);
        setLanguage(undefined);
        // Fail closed: network errors never grant privileged visual access.
        setAccessMode("general");
      }
    }

    function refreshSharedSession() {
      const now = Date.now();
      if (activeRequest) return;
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

  return pathname !== "/" && pathname !== "/jobs" && !pathname.startsWith("/jobs/") ? (
    <GlobalWorkspaceMenu accessMode={accessMode} staffPermissions={staffPermissions} initialLanguage={language} />
  ) : null;
}
