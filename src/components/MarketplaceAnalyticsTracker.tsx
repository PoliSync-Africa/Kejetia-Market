"use client";

import { useEffect } from "react";
import { usePathname } from "next/navigation";
import { trackMarketplaceEvent } from "@/lib/analytics-client";

const PREFERENCES_KEY = "kejetia-cookie-preferences";
function readConsent(): boolean {
  try { return JSON.parse(localStorage.getItem(PREFERENCES_KEY) || "null")?.analytics === true; }
  catch { return false; }
}

export default function MarketplaceAnalyticsTracker() {
  const pathname = usePathname();
  useEffect(() => {
    let cancelled = false;
    const track = async () => {
      if (cancelled || !readConsent()) return;
      await trackMarketplaceEvent("page_view");
      const lowerPath = (pathname || "/").toLowerCase();
      if (/\/(products?|item)\/[^/]+/.test(lowerPath)) await trackMarketplaceEvent("product_view");
      const params = new URLSearchParams(window.location.search);
      if (lowerPath.includes("/search") || params.has("q") || params.has("search")) await trackMarketplaceEvent("search");
    };
    void track();
    const onConsent = () => { void track(); };
    window.addEventListener("kejetia-cookie-preferences-updated", onConsent);
    return () => { cancelled = true; window.removeEventListener("kejetia-cookie-preferences-updated", onConsent); };
  }, [pathname]);
  return null;
}
