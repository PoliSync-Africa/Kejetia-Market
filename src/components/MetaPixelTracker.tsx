"use client";

import { useEffect, useRef, useState } from "react";
import { usePathname } from "next/navigation";
import { isAnalyticsPublicPath } from "@/lib/analytics-path-policy";

const PREFERENCES_KEY = "kejetia-cookie-preferences";
const PIXEL_ID = "1126045026692581";
const SCRIPT_ID = "kejetia-meta-pixel";

type MetaPixelStatus = "consent-required" | "loading" | "loaded" | "failed" | "revoked";
type Pixel = ((...args: unknown[]) => void) & {
  callMethod?: (...args: unknown[]) => void;
  push?: (...args: unknown[]) => void;
  queue?: unknown[][];
  loaded?: boolean;
  version?: string;
  disablePushState?: boolean;
};

declare global {
  interface Window {
    fbq?: Pixel;
    _fbq?: Pixel;
    __kejetiaMetaPixelStatus?: MetaPixelStatus;
  }
}

function reportPixelStatus(status: MetaPixelStatus) {
  if (typeof window === "undefined") return;
  window.__kejetiaMetaPixelStatus = status;
  window.dispatchEvent(new CustomEvent<MetaPixelStatus>("kejetia-meta-pixel-status", { detail: status }));
}

function hasAdvertisingConsent(): boolean {
  try {
    return JSON.parse(window.localStorage.getItem(PREFERENCES_KEY) || "null")?.advertising === true;
  } catch {
    return false;
  }
}

function getPixel(): Pixel | undefined {
  return window.fbq;
}

function isRegistrationCompletePath(pathname: string): boolean {
  return /^\/seller\/registration-complete\/?$/i.test(pathname);
}

function isPixelEligiblePath(pathname: string): boolean {
  return isAnalyticsPublicPath(pathname) || isRegistrationCompletePath(pathname);
}

function ensurePixel(retry = false): void {
  if (typeof window === "undefined" || !hasAdvertisingConsent()) {
    reportPixelStatus("consent-required");
    return;
  }

  const existingScript = document.getElementById(SCRIPT_ID) as HTMLScriptElement | null;
  if (!retry && window.fbq?.loaded) {
    window.fbq("consent", "grant");
    reportPixelStatus("loaded");
    return;
  }
  if (!retry && existingScript) {
    reportPixelStatus(existingScript.dataset.status === "failed" ? "failed" : "loading");
    return;
  }

  if (retry || window.fbq) {
    existingScript?.remove();
    delete window.fbq;
    delete window._fbq;
  }

  const pixel = function (...args: unknown[]) {
    if (pixel.callMethod) pixel.callMethod(...args);
    else (pixel.queue ||= []).push(args);
  } as Pixel;
  pixel.queue = [];
  pixel.push = pixel;
  pixel.loaded = false;
  pixel.version = "2.0";
  // We emit PageView manually after public-route checks. Disable Meta's automatic
  // History API page views so it cannot bypass private-route filtering or duplicate events.
  pixel.disablePushState = true;
  window.fbq = pixel;
  window._fbq = pixel;
  pixel("consent", "grant");
  pixel("init", PIXEL_ID);

  const script = document.createElement("script");
  script.id = SCRIPT_ID;
  script.dataset.status = "loading";
  script.async = true;
  script.src = "https://connect.facebook.net/en_US/fbevents.js";
  const nonce = document.querySelector<HTMLScriptElement>("script[nonce]")?.nonce;
  if (nonce) script.nonce = nonce;
  // Ignore callbacks from stale/replaced script instances or pixels. A late callback
  // must not overwrite the current status or mutate the active Pixel state.
  const isCurrentRequest = () =>
    document.getElementById(SCRIPT_ID) === script &&
    window.fbq === pixel &&
    window._fbq === pixel;
  script.onload = () => {
    if (!isCurrentRequest()) return;
    if (!hasAdvertisingConsent()) {
      script.dataset.status = "revoked";
      // The library script has loaded even though consent is currently revoked.
      // Mark it loaded so a later consent grant can reuse it instead of waiting forever.
      pixel.loaded = true;
      pixel("consent", "revoke");
      if (Array.isArray(pixel.queue)) {
        pixel.queue = pixel.queue.filter(args =>
          args[0] === "init" || (args[0] === "consent" && args[1] === "revoke")
        );
      }
      reportPixelStatus("revoked");
      return;
    }
    script.dataset.status = "loaded";
    pixel.loaded = true;
    // Apply the latest consent decision after load in case the user withdrew and
    // then re-enabled consent while the request was still in flight.
    pixel("consent", "grant");
    reportPixelStatus("loaded");
  };
  script.onerror = () => {
    if (!isCurrentRequest()) return;
    const consentStillAllowed = hasAdvertisingConsent();
    script.dataset.status = consentStillAllowed ? "failed" : "revoked";
    script.remove();
    if (window.fbq === pixel) delete window.fbq;
    if (window._fbq === pixel) delete window._fbq;
    // A late network error must not overwrite a consent revocation in the UI.
    reportPixelStatus(consentStillAllowed ? "failed" : "revoked");
  };
  reportPixelStatus("loading");
  document.head.appendChild(script);
}

export default function MetaPixelTracker() {
  const pathname = usePathname() || "/";
  const [advertisingConsent, setAdvertisingConsent] = useState(false);
  const [pixelReady, setPixelReady] = useState(false);
  const lastPageEvent = useRef("");

  useEffect(() => {
    const syncConsent = () => {
      const allowed = hasAdvertisingConsent();
      setAdvertisingConsent(allowed);
      if (!allowed) {
        const pixel = getPixel();
        const pixelExists = Boolean(pixel);
        pixel?.("consent", "revoke");
        // Drop queued tracking events on consent withdrawal so a later retry
        // cannot send events collected before consent was revoked.
        if (Array.isArray(pixel?.queue)) {
          pixel.queue = pixel.queue.filter(args =>
            args[0] === "init" || (args[0] === "consent" && args[1] === "revoke")
          );
        }
        setPixelReady(false);
        lastPageEvent.current = "";
        reportPixelStatus(pixelExists ? "revoked" : "consent-required");
        return;
      }
      if (isPixelEligiblePath(pathname)) {
        ensurePixel();
      } else {
        setPixelReady(false);
      }
    };
    const onPixelStatus = (event: Event) => {
      const status = (event as CustomEvent<MetaPixelStatus>).detail;
      setPixelReady(status === "loaded");
    };
    const onRetry = () => {
      if (!hasAdvertisingConsent()) {
        reportPixelStatus("consent-required");
        return;
      }
      if (!isPixelEligiblePath(pathname)) {
        setPixelReady(false);
        return;
      }

      const existingScript = document.getElementById(SCRIPT_ID) as HTMLScriptElement | null;
      if (window.fbq?.loaded) {
        window.fbq("consent", "grant");
        reportPixelStatus("loaded");
        return;
      }
      // Do not replace a script request that is already in flight. A retry is only
      // useful after a real failure, and replacing a working queue can lose events.
      if (existingScript?.dataset.status === "loading") {
        reportPixelStatus("loading");
        return;
      }
      ensurePixel(true);
    };
    const onOnline = () => {
      // Network reconnects should only retry a failed load, never reset a working Pixel.
      if (window.__kejetiaMetaPixelStatus !== "failed") return;
      onRetry();
    };

    window.addEventListener("kejetia-cookie-preferences-updated", syncConsent);
    window.addEventListener("storage", syncConsent);
    window.addEventListener("kejetia-meta-pixel-status", onPixelStatus);
    window.addEventListener("kejetia-meta-pixel-retry", onRetry);
    window.addEventListener("online", onOnline);
    syncConsent();
    return () => {
      window.removeEventListener("kejetia-cookie-preferences-updated", syncConsent);
      window.removeEventListener("storage", syncConsent);
      window.removeEventListener("kejetia-meta-pixel-status", onPixelStatus);
      window.removeEventListener("kejetia-meta-pixel-retry", onRetry);
      window.removeEventListener("online", onOnline);
    };
  }, [pathname]);

  useEffect(() => {
    if (!advertisingConsent || !pixelReady || !hasAdvertisingConsent()) return;

    const lowerPath = pathname.toLowerCase();
    if (/^\/seller\/registration-complete\/?$/.test(lowerPath)) {
      // Meta derives the event source URL from the browser URL. Suppress events
      // whenever query strings or fragments could contain sensitive user data.
      if (window.location.search || window.location.hash) return;
      const conversionKey = "registration:" + lowerPath;
      if (lastPageEvent.current !== conversionKey) {
        getPixel()?.("track", "CompleteRegistration");
        lastPageEvent.current = conversionKey;
      }
      return;
    }

    if (!isAnalyticsPublicPath(pathname)) return;
    // Meta derives the event source URL from the browser URL, so do not emit
    // events on URLs whose query or fragment could contain sensitive values.
    if (window.location.search || window.location.hash) return;
    const pageKey = "page:" + pathname;
    if (lastPageEvent.current === pageKey) return;
    getPixel()?.("track", "PageView");
    lastPageEvent.current = pageKey;

    const segments = lowerPath.split("/").filter(Boolean);
    const productRoute =
      segments.length >= 2 &&
      ["product", "products", "item"].includes(segments[segments.length - 2]);
    if (productRoute) getPixel()?.("track", "ViewContent");

    const params = new URLSearchParams(window.location.search);
    if (lowerPath.includes("/search") || params.has("q") || params.has("search")) {
      getPixel()?.("track", "Search");
    }
  }, [pathname, advertisingConsent, pixelReady]);

  useEffect(() => {
    if (!advertisingConsent || !pixelReady || !isAnalyticsPublicPath(pathname)) return;

    const onContact = (event: MouseEvent) => {
      if (
        !hasAdvertisingConsent() ||
        !isAnalyticsPublicPath(pathname) ||
        window.location.search ||
        window.location.hash
      ) return;
      const target = event.target;
      if (!(target instanceof Element)) return;
      const element = target.closest("a,button,[role='button']");
      if (!element) return;
      const href = element instanceof HTMLAnchorElement ? element.href : "";
      const label = (element.textContent || "").trim().toLowerCase();
      const contactLink = /^(tel:|https:\/\/wa\.me\/|https:\/\/api\.whatsapp\.com\/)/i.test(href);
      const contactLabel = /\b(contact seller|call seller|whatsapp seller|message seller)\b/.test(label);
      if (contactLink || contactLabel) getPixel()?.("track", "Contact");
    };

    document.addEventListener("click", onContact, true);
    return () => document.removeEventListener("click", onContact, true);
  }, [advertisingConsent, pathname, pixelReady]);

  return null;
}
