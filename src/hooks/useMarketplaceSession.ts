import { useCallback, useEffect, useState } from "react";

export type MarketplaceSessionUser = {
  profilePhotoUrl?: string | null;
  firstName?: string | null;
  legalFirstName?: string | null;
  surname?: string | null;
  lastName?: string | null;
  legalSurname?: string | null;
  role?: string | null;
  sellerStatus?: string | null;
  advertiserAccount?: unknown;
};

type AuthPayload = { authenticated?: boolean; user?: MarketplaceSessionUser | null };

export function useMarketplaceSession() {
  const [user, setUser] = useState<MarketplaceSessionUser | null>(null);
  const [loading, setLoading] = useState(true);

  const refresh = useCallback(async () => {
    try {
      const response = await fetch("/api/auth/me", { cache: "no-store", credentials: "same-origin" });
      const data = await response.json().catch(() => ({})) as AuthPayload;
      setUser(response.ok && data.authenticated === true ? data.user ?? null : null);
    } catch {
      setUser(null);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    let active = true;
    const refreshActive = async () => {
      try {
        const response = await fetch("/api/auth/me", { cache: "no-store", credentials: "same-origin" });
        const data = await response.json().catch(() => ({})) as AuthPayload;
        if (active) setUser(response.ok && data.authenticated === true ? data.user ?? null : null);
      } catch {
        if (active) setUser(null);
      } finally {
        if (active) setLoading(false);
      }
    };
    void refreshActive();
    const onVisibilityChange = () => { if (document.visibilityState === "visible") void refreshActive(); };
    window.addEventListener("focus", refreshActive);
    window.addEventListener("pageshow", refreshActive);
    document.addEventListener("visibilitychange", onVisibilityChange);
    return () => {
      active = false;
      window.removeEventListener("focus", refreshActive);
      window.removeEventListener("pageshow", refreshActive);
      document.removeEventListener("visibilitychange", onVisibilityChange);
    };
  }, []);

  return {
    user,
    loading,
    isAuthenticated: Boolean(user),
    refresh,
    profilePhotoUrl: user?.profilePhotoUrl || null,
    fullName: [user?.firstName || user?.legalFirstName, user?.surname || user?.lastName || user?.legalSurname]
      .filter((part): part is string => typeof part === "string" && part.trim().length > 0)
      .map(part => part.trim())
      .join(" "),
    accountRole: String(user?.role || "").toLowerCase(),
    sellerStatus: String(user?.sellerStatus || "").toLowerCase(),
    hasCompanyAccount: Boolean(user?.advertiserAccount),
  };
}
