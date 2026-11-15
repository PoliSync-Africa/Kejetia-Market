"use client";

import { useEffect } from "react";
import { usePathname, useSearchParams } from "next/navigation";

const PREFERENCES_KEY = "kejetia-cookie-preferences";
const VISITOR_KEY = "kejetia-analytics-visitor";
const SESSION_KEY = "kejetia-analytics-session";

function id() {
  const bytes = new Uint8Array(18);
  crypto.getRandomValues(bytes);
  return Array.from(bytes, value => value.toString(16).padStart(2, "0")).join("");
}
function readConsent(): boolean {
  try { return JSON.parse(localStorage.getItem(PREFERENCES_KEY) || "null")?.analytics === true; }
  catch { return false; }
}

export default function MarketplaceAnalyticsTracker() {
  const pathname = usePathname();
  const searchParams = useSearchParams();
  useEffect(() => {
    let cancelled = false;
    const track = async () => {
      if (cancelled || !readConsent()) return;
      try {
        let visitorId = sessionStorage.getItem(VISITOR_KEY) || localStorage.getItem(VISITOR_KEY);
        if (!visitorId) visitorId = id();
        localStorage.setItem(VISITOR_KEY, visitorId);
        let sessionId = sessionStorage.getItem(SESSION_KEY);
        if (!sessionId) { sessionId = id(); sessionStorage.setItem(SESSION_KEY, sessionId); }
        const width = window.innerWidth;
        const deviceClass = width < 640 ? "mobile" : width < 1024 ? "tablet" : "desktop";
        const params = new URLSearchParams(searchParams.toString());
        let source = "direct";
        try {
          const campaign = params.get("utm_source");
          if (campaign) source = campaign.toLowerCase().replace(/[^a-z0-9_-]/g, "").slice(0, 40) || "campaign";
          else if (document.referrer) source = new URL(document.referrer).hostname.replace(/[^a-z0-9_-]/gi, "-").slice(0, 40) || "referral";
        } catch { source = "referral"; }
        await fetch("/api/analytics/events", {
          method: "POST", headers: { "Content-Type": "application/json", Accept: "application/json" },
          credentials: "same-origin", keepalive: true,
          body: JSON.stringify({ consent: true, event: "page_view", path: pathname || "/", visitorId, sessionId, deviceClass, source })
        });
      } catch { /* Analytics must never interrupt shopping if storage or network is unavailable. */ }
    };
    void track();
    const onConsent = () => { void track(); };
    window.addEventListener("kejetia-cookie-preferences-updated", onConsent);
    return () => { cancelled = true; window.removeEventListener("kejetia-cookie-preferences-updated", onConsent); };
  }, [pathname, searchParams]);
  return null;
}
