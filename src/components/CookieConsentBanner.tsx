"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { Cookie } from "lucide-react";

type Consent = { necessary: true; analytics: boolean; advertising: boolean };
type ConsentDecision = { choice: "accepted" | "rejected" | "customized"; decidedAt: number; nextReminderAt?: number };
const STORAGE_KEY = "kejetia-cookie-preferences";
const DECISION_KEY = "kejetia-cookie-consent-decision";
const MIN_REJECTION_REMINDER_MS = 7 * 24 * 60 * 60 * 1000;
const MAX_REJECTION_REMINDER_MS = 21 * 24 * 60 * 60 * 1000;
const CONSENT_RENEWAL_MS = 180 * 24 * 60 * 60 * 1000;

function randomRejectionReminderAt(now: number) {
  const range = MAX_REJECTION_REMINDER_MS - MIN_REJECTION_REMINDER_MS;
  return now + MIN_REJECTION_REMINDER_MS + Math.floor(Math.random() * (range + 1));
}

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
        } else {
          const decisionRaw = window.localStorage.getItem(DECISION_KEY);
          if (!decisionRaw) {
            // A preference record without its matching decision is incomplete;
            // ask again rather than silently treating it as permanent consent.
            setVisible(true);
          } else {
            const decision = JSON.parse(decisionRaw) as Partial<ConsentDecision>;
            const decidedAt = typeof decision.decidedAt === "number" ? decision.decidedAt : 0;
            if (!decidedAt || Date.now() - decidedAt >= CONSENT_RENEWAL_MS) {
              setVisible(true);
            } else if (decision.choice === "rejected") {
              const now = Date.now();
              const nextReminderAt = typeof decision.nextReminderAt === "number"
                ? decision.nextReminderAt
                : randomRejectionReminderAt(typeof decision.decidedAt === "number" ? decision.decidedAt : now);
              if (now >= nextReminderAt) {
                setVisible(true);
                // Advance the reminder window so a reload does not show the banner on every visit.
                window.localStorage.setItem(DECISION_KEY, JSON.stringify({
                  ...decision,
                  nextReminderAt: randomRejectionReminderAt(now)
                }));
              } else if (typeof decision.nextReminderAt !== "number") {
                window.localStorage.setItem(DECISION_KEY, JSON.stringify({ ...decision, nextReminderAt }));
              }
            }
          }
        }
      }
    } catch {
      // If storage is blocked or malformed, still offer clear consent controls.
      setVisible(true);
    }
    setReady(true);
  }, []);

  function save(analytics: boolean, advertising: boolean) {
    const consent: Consent = { necessary: true, analytics, advertising };
    const now = Date.now();
    const choice = analytics && advertising
      ? "accepted"
      : !analytics && !advertising
        ? "rejected"
        : "customized";
    const decision: ConsentDecision = {
      choice,
      decidedAt: now,
      ...(choice === "rejected" ? { nextReminderAt: randomRejectionReminderAt(now) } : {})
    };
    try {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(consent));
      window.localStorage.setItem(DECISION_KEY, JSON.stringify(decision));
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
          <h2 style={{ margin: "0 0 6px", fontSize: 17, fontWeight: 800 }}>Your cookie preferences</h2>
          <p style={{ margin: "0 0 12px" }}>
            Kejetia Online Mall uses essential cookies to keep the site working. With your permission, optional cookies help us understand site usage and improve your experience.
          </p>
          <div style={{ display: "flex", flexWrap: "wrap", alignItems: "center", gap: 8 }}>
            <button type="button" onClick={() => save(true, true)} style={{ border: "1px solid #F36F21", borderRadius: 3, padding: "9px 16px", background: "#F36F21", color: "#fff", fontWeight: 700, cursor: "pointer" }}>Accept</button>
            <button type="button" onClick={() => save(false, false)} style={{ border: "1px solid #202124", borderRadius: 3, padding: "9px 16px", background: "#202124", color: "#fff", fontWeight: 700, cursor: "pointer" }}>Reject</button>
            <Link href="/cookies" style={{ display: "inline-flex", alignItems: "center", minHeight: 38, padding: "0 6px", color: "#202124", textDecoration: "underline", fontWeight: 700 }}>Manage preferences</Link>
          </div>
        </div>
      </div>
    </aside>
  );
}
