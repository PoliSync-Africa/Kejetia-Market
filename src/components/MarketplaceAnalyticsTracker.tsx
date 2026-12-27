"use client";

import { useEffect } from "react";
import { usePathname } from "next/navigation";
import { clearAnalyticsIdentifiers, trackMarketplaceEvent, trackVendorListingEvent } from "@/lib/analytics-client";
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
        if (!active) return;
        const listingRoot = document.querySelector<HTMLElement>("[data-listing-product-id]");
        const productId = listingRoot?.dataset.listingProductId || "";
        if (/^[a-f0-9]{24}$/i.test(productId)) {
          await trackVendorListingEvent(productId, "view");
        }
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

    // Site-wide contact totals stay in the existing collection. Listing metrics
    // receive only product ID + channel, never the contact destination or message.
    const onContactClick = (event: MouseEvent) => {
      if (!readConsent() || !isAnalyticsPublicPath(pathname || "/")) return;
      const target = event.target;
      if (!(target instanceof Element)) return;
      const control = target.closest("a, button, [data-analytics-event]");
      if (!(control instanceof HTMLElement)) return;
      const href = control instanceof HTMLAnchorElement ? control.getAttribute("href") || "" : "";
      const explicitEvent = control.getAttribute("data-analytics-event") === "contact_click";
      const isPhone = /^tel:/i.test(href);
      const isWhatsApp = /(?:wa\.me\/|whatsapp\.com\/)/i.test(href);
      const isProductMessage = /(?:^|\/)messages(?:\?|$)/i.test(href) && /[?&]productId=/i.test(href);
      const rawChannel = control.getAttribute("data-contact-channel");
      const productId = control.getAttribute("data-product-id") || "";
      const channel = rawChannel === "call" || rawChannel === "whatsapp" || rawChannel === "message" ? rawChannel : null;
      if (channel && /^[a-f0-9]{24}$/i.test(productId)) {
        void trackVendorListingEvent(productId, channel);
      }
      if (explicitEvent || isPhone || isWhatsApp || isProductMessage || channel) {
        void trackMarketplaceEvent("contact_click");
      }
    };

    window.addEventListener("kejetia-cookie-preferences-updated", onConsent);
    document.addEventListener("click", onContactClick, true);
    void track();

    return () => {
      active = false;
      window.removeEventListener("kejetia-cookie-preferences-updated", onConsent);
      document.removeEventListener("click", onContactClick, true);
    };
  }, [pathname]);

  return null;
}
