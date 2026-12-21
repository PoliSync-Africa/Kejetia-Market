"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { Cookie, X } from "lucide-react";

type Consent = { necessary: true; analytics: boolean; advertising: boolean };
const STORAGE_KEY = "kejetia-cookie-preferences";

export default function CookieConsentBanner() {
  const [visible, setVisible] = useState(false);
  const [ready, setReady] = useState(false);

  useEffect(() => {
    try {
      const raw = window.localStorage.getItem(STORAGE_KEY);
      if (!raw) {
        setVisible(true);
      } else {
        const parsed = JSON.parse(raw) as Partial<Consent>;
        if (parsed.necessary !== true || typeof parsed.analytics !== "boolean" || typeof parsed.advertising !== "boolean") {
          setVisible(true);
        }
      }
    } catch {
      // If storage is blocked, still offer the visitor clear consent controls.
      setVisible(true);
    }
    setReady(true);
  }, []);

  function save(analytics: boolean, advertising: boolean) {
    const consent: Consent = { necessary: true, analytics, advertising };
    try {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(consent));
      if (!analytics) {
        window.localStorage.removeItem("kejetia-analytics-visitor");
        window.sessionStorage.removeItem("kejetia-analytics-session");
      }
      window.dispatchEvent(new CustomEvent("kejetia-cookie-preferences-updated", { detail: consent }));
    } catch {
      // The choice is applied for this page view even when browser storage is blocked.
    }
    setVisible(false);
  }

  if (!ready || !visible) return null;

  return (
    <aside
      aria-label="Cookie consent notice"
      aria-live="polite"
      style={{
        position: "fixed",
        zIndex: 10000,
        left: 16,
        right: 16,
        bottom: 16,
        maxWidth: 920,
        margin: "0 auto",
        padding: "18px 20px",
        border: "1px solid #d1d5db",
        borderTop: "4px solid #F36F21",
        borderRadius: 4,
        background: "#fff",
        color: "#202124",
        boxShadow: "0 8px 32px rgba(0,0,0,.18)",
        fontSize: 14,
        lineHeight: 1.5
      }}
    >
      <div style={{ display: "flex", alignItems: "flex-start", gap: 12 }}>
        <Cookie aria-hidden="true" size={22} color="#F36F21" style={{ flex: "0 0 auto", marginTop: 2 }} />
        <div style={{ flex: 1, minWidth: 0 }}>
          <h2 style={{ margin: "0 0 6px", fontSize: 17, fontWeight: 800 }}>Manage your cookie preferences</h2>
          <p style={{ margin: "0 0 12px" }}>
            Kejetia Online Mall uses essential cookies and browser storage to operate securely. With your consent, we may also use optional analytics and advertising technologies, including Meta Pixel, to understand site usage and measure advertising performance. Optional tracking remains disabled unless you choose to enable it. You can change your preferences at any time.
          </p>
          <div style={{ display: "flex", flexWrap: "wrap", alignItems: "center", gap: 8 }}>
            <button type="button" onClick={() => save(true, true)} style={{ border: "1px solid #F36F21", borderRadius: 3, padding: "9px 13px", background: "#F36F21", color: "#fff", fontWeight: 700, cursor: "pointer" }}>Accept all cookies</button>
            <button type="button" onClick={() => save(false, false)} style={{ border: "1px solid #202124", borderRadius: 3, padding: "9px 13px", background: "#202124", color: "#fff", fontWeight: 700, cursor: "pointer" }}>Reject optional cookies</button>
            <Link href="/cookies" style={{ display: "inline-flex", alignItems: "center", minHeight: 38, padding: "0 6px", color: "#202124", textDecoration: "underline", fontWeight: 700 }}>Manage preferences</Link>
          </div>
        </div>
        <button type="button" aria-label="Close cookie consent notice without saving a choice" title="Close notice" onClick={() => setVisible(false)} style={{ flex: "0 0 auto", display: "grid", placeItems: "center", width: 30, height: 30, border: "1px solid #d1d5db", borderRadius: 3, background: "#fff", color: "#4b5563", cursor: "pointer" }}>
          <X size={16} />
        </button>
      </div>
    </aside>
  );
}
