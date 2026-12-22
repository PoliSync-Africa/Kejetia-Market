"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { Activity, AlertTriangle, CheckCircle2, ExternalLink, RefreshCw, ShieldCheck } from "lucide-react";

type PixelStatus = "checking" | "consent-required" | "not-loaded" | "loading" | "loaded" | "failed" | "revoked";

const PREFERENCES_KEY = "kejetia-cookie-preferences";
const SCRIPT_ID = "kejetia-meta-pixel";
const STATUS_EVENT = "kejetia-meta-pixel-status";

function readPixelStatus(): PixelStatus {
  let advertisingConsent = false;
  try {
    advertisingConsent = JSON.parse(window.localStorage.getItem(PREFERENCES_KEY) || "null")?.advertising === true;
  } catch {
    advertisingConsent = false;
  }

  const current = (window as Window & { __kejetiaMetaPixelStatus?: PixelStatus }).__kejetiaMetaPixelStatus;
  // Preserve the explicit withdrawal state, but never let a stale loaded/loading
  // status override the current consent decision.
  if (!advertisingConsent) return current === "revoked" ? "revoked" : "consent-required";

  const script = document.getElementById(SCRIPT_ID) as HTMLScriptElement | null;
  if (current) return current;
  const status = script?.dataset.status;
  if (status === "loaded" || status === "loading" || status === "failed" || status === "revoked") return status;

  // A direct visit to this private dashboard should not initialize Meta's script.
  return "not-loaded";
}

const statusCopy: Record<PixelStatus, { label: string; description: string; tone: string }> = {
  checking: {
    label: "Checking",
    description: "Reading this browser's saved advertising consent and Pixel loader state.",
    tone: "neutral"
  },
  "consent-required": {
    label: "Disabled by consent",
    description: "Advertising consent is off. Meta Pixel must remain inactive until optional advertising consent is enabled.",
    tone: "warning"
  },
  revoked: {
    label: "Consent withdrawn",
    description: "Advertising consent was withdrawn in this browser. Meta Pixel tracking is disabled.",
    tone: "warning"
  },
  "not-loaded": {
    label: "Not loaded here",
    description: "The private Super Admin dashboard does not initialize Meta tracking. Open the public storefront to test Pixel loading after consent is enabled.",
    tone: "neutral"
  },
  loading: {
    label: "Loading",
    description: "The Meta Pixel script request is in progress.",
    tone: "warning"
  },
  loaded: {
    label: "Script loaded",
    description: "The Pixel script loaded in this browser. This confirms loading only; check Meta Events Manager to confirm that Meta receives events.",
    tone: "success"
  },
  failed: {
    label: "Load failed",
    description: "The Pixel script failed to load. Network restrictions, privacy extensions, or a temporary connection error may be responsible. Visit the public storefront to retry.",
    tone: "danger"
  }
};

export default function MetaPixelStatusCard() {
  const [status, setStatus] = useState<PixelStatus>("checking");
  const current = statusCopy[status];
  const toneStyle: Record<string, React.CSSProperties> = {
    success: { background: "#e8f7ed", color: "#146c38" },
    warning: { background: "#fff2e5", color: "#8b4300" },
    danger: { background: "#fdecec", color: "#a32121" },
    neutral: { background: "#f0f1f3", color: "#444" }
  };

  useEffect(() => {
    const sync = () => setStatus(readPixelStatus());
    const onPixelStatus = (event: Event) => {
      const nextStatus = (event as CustomEvent<PixelStatus>).detail;
      if (nextStatus && nextStatus in statusCopy) setStatus(nextStatus);
      else sync();
    };

    sync();
    window.addEventListener(STATUS_EVENT, onPixelStatus);
    window.addEventListener("kejetia-cookie-preferences-updated", sync);
    window.addEventListener("storage", sync);
    window.addEventListener("online", sync);
    return () => {
      window.removeEventListener(STATUS_EVENT, onPixelStatus);
      window.removeEventListener("kejetia-cookie-preferences-updated", sync);
      window.removeEventListener("storage", sync);
      window.removeEventListener("online", sync);
    };
  }, []);

  return (
    <section
      className="dashboard-card"
      aria-labelledby="meta-pixel-status-title"
      style={{ margin: "18px 0", padding: 20, border: "1px solid var(--border, #e5e5e5)", borderRadius: 16 }}
    >
      <div style={{ display: "flex", alignItems: "flex-start", gap: 12 }}>
        <span aria-hidden="true" style={{ display: "inline-flex", alignItems: "center", justifyContent: "center", width: 42, height: 42, flexShrink: 0, borderRadius: 12, background: "#FFF4ED", color: "#F36F21" }}>
          <Activity size={21} />
        </span>
        <div style={{ minWidth: 0, flex: 1 }}>
          <div style={{ display: "flex", flexWrap: "wrap", alignItems: "center", justifyContent: "space-between", gap: 10 }}>
            <h2 id="meta-pixel-status-title" style={{ margin: 0, fontSize: 18, fontWeight: 800 }}>Meta Pixel tracking</h2>
            <span role="status" style={{ ...toneStyle[current.tone], borderRadius: 999, padding: "6px 10px", fontSize: 12, fontWeight: 800 }}>{current.label}</span>
          </div>
          <p style={{ color: "var(--muted, #666)", fontSize: 13, lineHeight: 1.6, margin: "8px 0 12px" }}>{current.description}</p>
          <p style={{ color: "var(--muted, #666)", fontSize: 12, lineHeight: 1.5, margin: "0 0 14px" }}>
            Pixel ID: <code>1126045026692581</code>. Public storefront events require advertising consent. Private admin page views and workspace URLs are excluded from Meta PageView tracking.
          </p>
          <div style={{ display: "flex", flexWrap: "wrap", gap: 8 }}>
            <button type="button" className="button button-soft" onClick={() => setStatus(readPixelStatus())}><RefreshCw size={15} /> Recheck status</button>
            <Link href="/cookies" className="button button-soft"><ShieldCheck size={15} /> Enable advertising consent</Link>
            <Link href="https://kejetiaonlinemall.com/" target="_blank" rel="noopener noreferrer" className="button button-primary"><ExternalLink size={15} /> Open public storefront</Link>
          </div>
          {status === "failed" && <p style={{ display: "flex", alignItems: "center", gap: 6, color: "#a32121", fontSize: 12, margin: "12px 0 0" }}><AlertTriangle size={14} /> This check does not expose private dashboard URLs to Meta.</p>}
          {status === "loaded" && <p style={{ display: "flex", alignItems: "center", gap: 6, color: "#146c38", fontSize: 12, margin: "12px 0 0" }}><CheckCircle2 size={14} /> Loaded state is reported by the script&apos;s onload event.</p>}
        </div>
      </div>
    </section>
  );
}
