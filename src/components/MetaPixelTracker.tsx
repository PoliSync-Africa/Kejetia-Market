"use client";

import { useEffect, useRef, useState } from "react";
import { usePathname } from "next/navigation";
import { isAnalyticsPublicPath } from "@/lib/analytics-path-policy";

const PREFERENCES_KEY = "kejetia-cookie-preferences";
const PIXEL_ID = "1126045026692581";
const SCRIPT_ID = "kejetia-meta-pixel";
const STATUS_EVENT = "kejetia-meta-pixel-status";
const RETRY_EVENT = "kejetia-meta-pixel-retry";

type PixelStatus = "consent-required" | "not-loaded" | "loading" | "loaded" | "error";

type Pixel = ((...args: unknown[]) => void) & {
  callMethod?: (...args: unknown[]) => void;
  push?: (...args: unknown[]) => void;
  queue?: unknown[][];
  loaded?: boolean;
  version?: string;
};

declare global {
  interface Window {
    fbq?: Pixel;
    _fbq?: Pixel;
  }
}

function publishPixelStatus(status: PixelStatus): void {
  if (typeof window === "undefined") return;
  window.dispatchEvent(new CustomEvent(STATUS_EVENT, { detail: { status } }));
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
  // Meta Pixel is restricted to public storefront paths. The completion route
  // is an explicit conversion-only exception and never emits a PageView.
  return isAnalyticsPublicPath(pathname) || isRegistrationCompletePath(pathname);
}

function readPixelStatus(): PixelStatus {
  if (!hasAdvertisingConsent()) return "consent-required";

  const script = document.getElementById(SCRIPT_ID) as HTMLScriptElement | null;
  const status = script?.dataset.pixelStatus;
  if (status === "loaded" || status === "loading" || status === "error") return status;
  return window.fbq ? "loading" : "not-loaded";
}

function revokePixelConsent(): void {
  const pixel = getPixel();
  if (!pixel) return;

  pixel("consent", "revoke");
  // If the script has not loaded yet, discard queued tracking events so an
  // event recorded before consent withdrawal cannot be sent on a later retry.
  if (Array.isArray(pixel.queue)) {
    pixel.queue = pixel.queue.filter(args =>
      args[0] === "init" || (args[0] === "consent" && args[1] === "revoke")
    );
  }
}

function ensurePixel(): boolean {
  if (typeof window === "undefined") return false;
  if (!hasAdvertisingConsent()) {
    publishPixelStatus("consent-required");
    return false;
  }

  if (!window.fbq) {
    const pixel = function (...args: unknown[]) {
      if (pixel.callMethod) pixel.callMethod(...args);
      else (pixel.queue ||= []).push(args);
    } as Pixel;
    pixel.queue = [];
    pixel.push = pixel;
    pixel.loaded = true;
    pixel.version = "2.0";
    window.fbq = pixel;
    window._fbq = pixel;
    pixel("init", PIXEL_ID);
  } else {
    getPixel()?.("consent", "grant");
  }

  const existingScript = document.getElementById(SCRIPT_ID) as HTMLScriptElement | null;
  if (existingScript?.dataset.pixelStatus === "loaded") {
    publishPixelStatus("loaded");
    return true;
  }
  if (existingScript?.dataset.pixelStatus === "loading") {
    publishPixelStatus("loading");
    return true;
  }

  // A failed script element must not permanently block retries. Replace it
  // when consent is still granted and the public tracker tries again.
  existingScript?.remove();

  const script = document.createElement("script");
  script.id = SCRIPT_ID;
  script.async = true;
  script.dataset.pixelStatus = "loading";
  script.src = "https://connect.facebook.net/en_US/fbevents.js";
  const nonce = document.querySelector<HTMLScriptElement>("script[nonce]")?.nonce;
  if (nonce) script.nonce = nonce;
  script.onload = () => {
    script.dataset.pixelStatus = "loaded";
    publishPixelStatus("loaded");
  };
  script.onerror = () => {
    script.dataset.pixelStatus = "error";
    publishPixelStatus("error");
  };
  document.head.appendChild(script);
  publishPixelStatus("loading");
  return true;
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
        revokePixelConsent();
        lastPageEvent.current = "";
        publishPixelStatus("consent-required");
      } else if (isPixelEligiblePath(pathname)) {
        if (ensurePixel()) setPixelReady(true);
      } else {
        // Do not initialize third-party advertising code on private workspace
        // routes. The Super Admin diagnostics view can still report a script
        // loaded earlier during a public storefront visit in this browser.
        publishPixelStatus(readPixelStatus());
      }
    };

    const retryPixel = () => {
      if (!hasAdvertisingConsent()) {
        publishPixelStatus("consent-required");
        return;
      }
      if (!isPixelEligiblePath(pathname)) {
        publishPixelStatus(readPixelStatus());
        return;
      }
      if (ensurePixel()) setPixelReady(true);
    };

    syncConsent();
    window.addEventListener("kejetia-cookie-preferences-updated", syncConsent);
    window.addEventListener("storage", syncConsent);
    window.addEventListener(RETRY_EVENT, retryPixel);
    window.addEventListener("online", retryPixel);
    return () => {
      window.removeEventListener("kejetia-cookie-preferences-updated", syncConsent);
      window.removeEventListener("storage", syncConsent);
      window.removeEventListener(RETRY_EVENT, retryPixel);
      window.removeEventListener("online", retryPixel);
    };
  }, [pathname]);

  useEffect(() => {
    if (!advertisingConsent || !isPixelEligiblePath(pathname) || !ensurePixel()) return;
    setPixelReady(true);
  }, [advertisingConsent, pathname]);

  useEffect(() => {
    if (!advertisingConsent || !pixelReady || !hasAdvertisingConsent()) return;

    const lowerPath = pathname.toLowerCase();
    // Registration completion is a meaningful conversion, but seller workspace
    // routes must never receive PageView events.
    if (isRegistrationCompletePath(lowerPath)) {
      const conversionKey = "registration:" + lowerPath;
      if (lastPageEvent.current !== conversionKey) {
        getPixel()?.("track", "CompleteRegistration");
        lastPageEvent.current = conversionKey;
      }
      return;
    }

    if (!isAnalyticsPublicPath(pathname)) return;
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
      if (!hasAdvertisingConsent()) return;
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
  }, [advertisingConsent, pixelReady, pathname]);

  return null;
}
