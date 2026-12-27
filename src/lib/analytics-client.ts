"use client";

import { normalizeAnalyticsPublicPath } from "@/lib/analytics-path-policy";

export type MarketplaceAnalyticsEvent = "page_view" | "product_view" | "search" | "contact_click" | "add_to_cart" | "begin_checkout" | "purchase" | "sign_up";

const PREFERENCES_KEY = "kejetia-cookie-preferences";
const VISITOR_KEY = "kejetia-analytics-visitor";
const SESSION_KEY = "kejetia-analytics-session";

function makeId() {
  const bytes = new Uint8Array(18);
  crypto.getRandomValues(bytes);
  return Array.from(bytes, value => value.toString(16).padStart(2, "0")).join("");
}
function consented() {
  try { return JSON.parse(localStorage.getItem(PREFERENCES_KEY) || "null")?.analytics === true; }
  catch { return false; }
}

export function clearAnalyticsIdentifiers() {
  if (typeof window === "undefined") return;
  try { window.localStorage.removeItem(VISITOR_KEY); } catch { /* Storage may be disabled. */ }
  try { window.sessionStorage.removeItem(SESSION_KEY); } catch { /* Storage may be disabled. */ }
}


 // Cookieless operational measurement: no browser storage or cross-page visitor identifier.
export async function trackAnonymousMarketplaceEvent(event: Extract<MarketplaceAnalyticsEvent, "page_view" | "product_view" | "search" | "contact_click">) {
  if (typeof window === "undefined") return;
  const path = normalizeAnalyticsPublicPath(window.location.pathname || "/");
  if (!path) return;
  try {
    const params = new URLSearchParams(window.location.search);
    const campaign = params.get("utm_source");
    const source = campaign ? campaign.toLowerCase().replace(/[^a-z0-9_-]/g, "").slice(0, 40) || "campaign" : "direct";
    await fetch("/api/analytics/anonymous-event", { method: "POST", headers: { "Content-Type": "application/json", Accept: "application/json" }, credentials: "same-origin", keepalive: true, body: JSON.stringify({ anonymous: true, event, path, width: window.innerWidth, source }) });
  } catch { /* Analytics must never interrupt browsing. */ }
}

export async function trackAnonymousVendorListingEvent(productId: string, event: VendorListingMetricEvent) {
  if (typeof window === "undefined" || !/^[a-f0-9]{24}$/i.test(productId)) return;
  const path = normalizeAnalyticsPublicPath(window.location.pathname || "/");
  if (!path) return;
  try {
    await fetch("/api/analytics/anonymous-listing-event", { method: "POST", headers: { "Content-Type": "application/json", Accept: "application/json" }, credentials: "same-origin", keepalive: true, body: JSON.stringify({ anonymous: true, productId, event, path }) });
  } catch { /* Listing analytics must never interrupt contact actions. */ }
}

export async function trackMarketplaceEvent(event: MarketplaceAnalyticsEvent) {
  if (typeof window === "undefined") return;
  if (!consented()) {
    clearAnalyticsIdentifiers();
    return;
  }
  try {
    let visitorId = localStorage.getItem(VISITOR_KEY);
    if (!visitorId) { visitorId = makeId(); localStorage.setItem(VISITOR_KEY, visitorId); }
    let sessionId = sessionStorage.getItem(SESSION_KEY);
    if (!sessionId) { sessionId = makeId(); sessionStorage.setItem(SESSION_KEY, sessionId); }
    const params = new URLSearchParams(window.location.search);
    let source = "direct";
    try {
      const campaign = params.get("utm_source");
      if (campaign) source = campaign.toLowerCase().replace(/[^a-z0-9_-]/g, "").slice(0, 40) || "campaign";
      else if (document.referrer) source = new URL(document.referrer).hostname.replace(/[^a-z0-9_-]/gi, "-").slice(0, 40) || "referral";
    } catch { source = "referral"; }
    const width = window.innerWidth;
    const deviceClass = width < 640 ? "mobile" : width < 1024 ? "tablet" : "desktop";
    await fetch("/api/analytics/events", {
      method: "POST", headers: { "Content-Type": "application/json", Accept: "application/json" },
      credentials: "same-origin", keepalive: true,
      body: JSON.stringify({ consent: true, event, path: normalizeAnalyticsPublicPath(window.location.pathname || "/") || "/", visitorId, sessionId, deviceClass, source })
    });
  } catch { /* Analytics must never interrupt shopping if storage or network is unavailable. */ }
}


export type VendorListingMetricEvent = "view" | "call" | "whatsapp" | "message";

export async function trackVendorListingEvent(productId: string, event: VendorListingMetricEvent) {
  if (typeof window === "undefined" || !/^[a-f0-9]{24}$/i.test(productId)) return;
  if (!consented()) {
    clearAnalyticsIdentifiers();
    return;
  }
  try {
    let visitorId = localStorage.getItem(VISITOR_KEY);
    if (!visitorId) { visitorId = makeId(); localStorage.setItem(VISITOR_KEY, visitorId); }
    const path = normalizeAnalyticsPublicPath(window.location.pathname || "/");
    if (!path) return;
    await fetch("/api/analytics/listing-event", {
      method: "POST",
      headers: { "Content-Type": "application/json", Accept: "application/json" },
      credentials: "same-origin",
      keepalive: true,
      body: JSON.stringify({ consent: true, productId, event, visitorId, path })
    });
  } catch {
    // Listing analytics must never interrupt browsing or contact actions.
  }
}

export async function trackAdvertisingEvent(campaignId: string, event: "impression" | "click") {
  if (typeof window === "undefined" || !/^[a-f0-9]{24}$/i.test(campaignId)) return;
  if (!consented()) return;
  try {
    let visitorId = localStorage.getItem(VISITOR_KEY);
    if (!visitorId) { visitorId = makeId(); localStorage.setItem(VISITOR_KEY, visitorId); }
    await fetch("/api/advertising/events", {
      method: "POST",
      headers: { "Content-Type": "application/json", Accept: "application/json" },
      credentials: "same-origin",
      keepalive: true,
      body: JSON.stringify({ consent: true, campaignId, event, visitorId })
    });
  } catch {
    // Measurement must never interrupt browsing or navigation.
  }
}
