"use client";

import { useEffect, useRef, useState } from "react";
import { usePathname } from "next/navigation";
import { isTrackablePublicPath } from "@/lib/site-analytics-policy";

const STORAGE_KEY = "kejetia-cookie-preferences";
const VISITOR_SESSION_KEY = "kejetia-analytics-session";

type Consent = { necessary?: true; analytics?: boolean; advertising?: boolean };

function readAnalyticsConsent(): boolean {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return false;
    const parsed = JSON.parse(raw) as Consent;
    return parsed.analytics === true;
  } catch {
    return false;
  }
}

function sessionIdentifier(): string | null {
  try {
    const saved = window.sessionStorage.getItem(VISITOR_SESSION_KEY);
    if (saved && /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(saved)) return saved;
    const created = window.crypto.randomUUID();
    window.sessionStorage.setItem(VISITOR_SESSION_KEY, created);
    return created;
  } catch {
    return null;
  }
}

function deviceCategory(): "mobile" | "tablet" | "desktop" | "unknown" {
  const width = window.matchMedia("(max-width: 767px)").matches ? window.innerWidth : window.innerWidth;
  if (!Number.isFinite(width) || width <= 0) return "unknown";
  if (width < 600) return "mobile";
  if (width < 1024) return "tablet";
  return "desktop";
}

function externalReferrerHost(): string | null {
  try {
    if (!document.referrer) return null;
    const referrer = new URL(document.referrer);
    if (referrer.hostname === window.location.hostname) return null;
    return referrer.hostname.toLocaleLowerCase("en-US").slice(0, 253);
  } catch {
    return null;
  }
}

/**
 * First-party, consent-gated visitor measurement.
 * It does not read account state, transmit IP addresses, include query strings,
 * or send raw browser identifiers. A random session key is hashed by the server.
 */
export default function PrivacyAwareAnalyticsTracker() {
  const pathname = usePathname();
  const [analyticsConsent, setAnalyticsConsent] = useState<boolean | null>(null);
  const lastSentPath = useRef<string | null>(null);

  useEffect(() => {
    const refreshConsent = () => setAnalyticsConsent(readAnalyticsConsent());
    refreshConsent();
    const onPreferenceUpdate = () => refreshConsent();
    const onStorage = (event: StorageEvent) => {
      if (event.key === STORAGE_KEY) refreshConsent();
    };
    window.addEventListener("kejetia-cookie-preferences-updated", onPreferenceUpdate);
    window.addEventListener("storage", onStorage);
    return () => {
      window.removeEventListener("kejetia-cookie-preferences-updated", onPreferenceUpdate);
      window.removeEventListener("storage", onStorage);
    };
  }, []);

  useEffect(() => {
    if (!pathname || analyticsConsent !== true) {
      lastSentPath.current = null;
      return;
    }
    if (!isTrackablePublicPath(pathname) || lastSentPath.current === pathname) return;
    const visitorId = sessionIdentifier();
    if (!visitorId) return;
    lastSentPath.current = pathname;

    void fetch("/api/analytics/collect", {
      method: "POST",
      headers: { "Content-Type": "application/json", Accept: "application/json" },
      body: JSON.stringify({
        eventId: window.crypto.randomUUID(),
        visitorId,
        analyticsConsent: true,
        path: pathname,
        referrerHost: externalReferrerHost(),
        device: deviceCategory(),
      }),
      cache: "no-store",
      keepalive: true,
    }).catch(() => {
      // Analytics is non-essential and must never interrupt shopping if unavailable.
    });
  }, [pathname, analyticsConsent]);

  return null;
}
