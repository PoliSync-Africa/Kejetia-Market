"use client";

import { useEffect, useRef, useState } from "react";
import { usePathname } from "next/navigation";
import { isAnalyticsPublicPath } from "@/lib/analytics-path-policy";

const PREFERENCES_KEY = "kejetia-cookie-preferences";
const PIXEL_ID = "1126045026692581";
const SCRIPT_ID = "kejetia-meta-pixel";

type Pixel = ((...args: unknown[]) => void) & {
  callMethod?: (...args: unknown[]) => void;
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

function ensurePixel(): boolean {
  if (typeof window === "undefined" || !hasAdvertisingConsent()) return false;

  if (!window.fbq) {
    const pixel = function (...args: unknown[]) {
      if (pixel.callMethod) pixel.callMethod(...args);
      else (pixel.queue ||= []).push(args);
    } as Pixel;
    pixel.queue = [];
    pixel.loaded = true;
    pixel.version = "2.0";
    window.fbq = pixel;
    window._fbq = pixel;
    pixel("init", PIXEL_ID);

    if (!document.getElementById(SCRIPT_ID)) {
      const script = document.createElement("script");
      script.id = SCRIPT_ID;
      script.async = true;
      script.src = "https://connect.facebook.net/en_US/fbevents.js";
      const nonce = document.querySelector<HTMLScriptElement>("script[nonce]")?.nonce;
      if (nonce) script.nonce = nonce;
      script.onerror = () => {
        // Advertising measurement must never interrupt marketplace functionality.
      };
      document.head.appendChild(script);
    }
  } else {
    getPixel()?.("consent", "grant");
  }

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
        getPixel()?.("consent", "revoke");
        lastPageEvent.current = "";
      } else if (ensurePixel()) {
        setPixelReady(true);
      }
    };

    syncConsent();
    window.addEventListener("kejetia-cookie-preferences-updated", syncConsent);
    window.addEventListener("storage", syncConsent);
    return () => {
      window.removeEventListener("kejetia-cookie-preferences-updated", syncConsent);
      window.removeEventListener("storage", syncConsent);
    };
  }, []);

  useEffect(() => {
    if (!advertisingConsent || !ensurePixel()) return;
    setPixelReady(true);
  }, [advertisingConsent]);

  useEffect(() => {
    if (!advertisingConsent || !pixelReady || !hasAdvertisingConsent()) return;

    const lowerPath = pathname.toLowerCase();
    // Registration completion is a meaningful conversion, but seller workspace
    // routes must never be sent to Meta as page URLs.
    if (/^\/seller\/registration-complete\/?$/.test(lowerPath)) {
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
    if (!advertisingConsent || !pixelReady) return;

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
  }, [advertisingConsent, pixelReady]);

  return null;
}
