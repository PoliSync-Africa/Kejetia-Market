"use client";

import { useEffect } from "react";
import { usePathname } from "next/navigation";
import { clearAnalyticsIdentifiers, trackMarketplaceEvent } from "@/lib/analytics-client";
import { isAnalyticsPublicPath } from "@/lib/analytics-path-policy";

const PREFERENCES_KEY = "kejetia-cookie-preferences";

function readConsent(): boolean {
  try {
    return JSON.parse(localStorage.getItem(PREFERENCES_KEY) || "null")?.analytics === true;
  } catch {
    return false;
  }
}

export default function MarketplaceAnalyticsTracker() {
  const pathname = usePathname();

  useEffect(() => {
    let active = true;

    const track = async () => {
      if (!active) return;
      if (!readConsent()) {
        clearAnalyticsIdentifiers();
        return;
      }
      const currentPath = pathname || "/";
      if (!isAnalyticsPublicPath(currentPath)) return;

      await trackMarketplaceEvent("page_view");
      if (!active) return;

      const lowerPath = currentPath.toLowerCase();
      const pathSegments = lowerPath.split("/").filter(Boolean);
      const isProductPath =
        pathSegments.length >= 2 &&
        ["product", "products", "item"].includes(pathSegments[pathSegments.length - 2]);

      if (isProductPath) {
        await trackMarketplaceEvent("product_view");
      }
      if (!active) return;

      const params = new URLSearchParams(window.location.search);
      if (
        lowerPath.includes("/search") ||
        params.has("q") ||
        params.has("search")
      ) {
        await trackMarketplaceEvent("search");
      }
    };

    const onConsent = () => {
      void track();
    };

    window.addEventListener("kejetia-cookie-preferences-updated", onConsent);
    void track();

    return () => {
      active = false;
      window.removeEventListener("kejetia-cookie-preferences-updated", onConsent);
    };
  }, [pathname]);

  return null;
}
