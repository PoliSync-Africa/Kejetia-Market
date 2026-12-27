"use client";

import { useEffect } from "react";
import { usePathname } from "next/navigation";
import { trackAnonymousMarketplaceEvent, trackAnonymousVendorListingEvent } from "@/lib/analytics-client";
import { isAnalyticsPublicPath } from "@/lib/analytics-path-policy";

export default function MarketplaceAnalyticsTracker() {
  const pathname = usePathname();
  useEffect(() => {
    let active = true;
    const track = async () => {
      if (!active) return;
      const currentPath = pathname || "/";
      if (!isAnalyticsPublicPath(currentPath)) return;
      await trackAnonymousMarketplaceEvent("page_view");
      if (!active) return;
      const lowerPath = currentPath.toLowerCase();
      const pathSegments = lowerPath.split("/").filter(Boolean);
      const isProductPath = pathSegments.length >= 2 && ["product", "products", "item"].includes(pathSegments[pathSegments.length - 2]);
      if (isProductPath) {
        await trackAnonymousMarketplaceEvent("product_view");
        if (!active) return;
        const listingRoot = document.querySelector<HTMLElement>("[data-listing-product-id]");
        const productId = listingRoot?.dataset.listingProductId || "";
        if (/^[a-f0-9]{24}$/i.test(productId)) await trackAnonymousVendorListingEvent(productId, "view");
      }
      if (!active) return;
      const params = new URLSearchParams(window.location.search);
      if (lowerPath.includes("/search") || params.has("q") || params.has("search")) await trackAnonymousMarketplaceEvent("search");
    };
    const onContactClick = (event: MouseEvent) => {
      if (!isAnalyticsPublicPath(pathname || "/")) return;
      const target = event.target;
      if (!(target instanceof Element)) return;
      const control = target.closest("a, button, [data-analytics-event]");
      if (!(control instanceof HTMLElement)) return;
      const href = control instanceof HTMLAnchorElement ? control.getAttribute("href") || "" : "";
      const lowerHref = href.toLowerCase();
      const explicitEvent = control.getAttribute("data-analytics-event") === "contact_click";
      const isPhone = lowerHref.startsWith("tel:");
      const isWhatsApp = lowerHref.includes("wa.me/") || lowerHref.includes("whatsapp.com/");
      const isProductMessage = lowerHref.includes("/messages") && lowerHref.includes("productid=");
      const rawChannel = control.getAttribute("data-contact-channel");
      const productId = control.getAttribute("data-product-id") || "";
      const channel = rawChannel === "call" || rawChannel === "whatsapp" || rawChannel === "message" ? rawChannel : null;
      if (channel && /^[a-f0-9]{24}$/i.test(productId)) void trackAnonymousVendorListingEvent(productId, channel);
      if (explicitEvent || isPhone || isWhatsApp || isProductMessage || channel) void trackAnonymousMarketplaceEvent("contact_click");
    };
    document.addEventListener("click", onContactClick, true);
    void track();
    return () => { active = false; document.removeEventListener("click", onContactClick, true); };
  }, [pathname]);
  return null;
}
