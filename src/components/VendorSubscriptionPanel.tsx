"use client";

import { useCallback, useEffect, useState } from "react";
import { CalendarClock, CreditCard, RefreshCw, ShieldCheck } from "lucide-react";

type SubscriptionStatus = {
  status: "trial" | "active" | "expired";
  currency: string;
  monthlyPriceGhs: number;
  trialStartedAt: string | null;
  trialEndsAt: string | null;
  currentPeriodEndAt: string | null;
  daysRemaining: number;
  canRenew: boolean;
};

function formatDate(value: string | null) {
  if (!value) return "Not available";
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? "Not available" : date.toLocaleDateString("en-GH", { year: "numeric", month: "short", day: "numeric" });
}

export default function VendorSubscriptionPanel() {
  const [status, setStatus] = useState<SubscriptionStatus | null>(null);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");

  const load = useCallback(async () => {
    try {
      const response = await fetch("/api/seller/subscription/status", { credentials: "same-origin", cache: "no-store" });
      const data = await response.json().catch(() => ({}));
      if (response.ok) setStatus(data as SubscriptionStatus);
      else setError(data.error || "Subscription status is unavailable.");
    } catch {
      setError("Subscription status is temporarily unavailable.");
    }
  }, []);

  useEffect(() => { void load(); }, [load]);

  async function renew() {
    setBusy(true);
    setError("");
    setMessage("");
    try {
      const response = await fetch("/api/seller/subscription/initialize", {
        method: "POST", credentials: "same-origin", cache: "no-store",
        headers: { "Content-Type": "application/json" }, body: JSON.stringify({})
      });
      const data = await response.json().catch(() => ({}));
      if (!response.ok || typeof data.authorizationUrl !== "string") throw new Error(data.error || "Could not start Paystack checkout.");
      window.location.assign(data.authorizationUrl);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not start Paystack checkout.");
      setBusy(false);
    }
  }

  if (!status && !error) return <section className="seller-review-panel" aria-live="polite">Loading subscription details…</section>;
  return <section className="seller-review-panel vendor-subscription-panel" aria-labelledby="vendor-subscription-title">
    <div className="page-title">
      <div><span className="section-kicker">VENDOR SUBSCRIPTION</span><h2 id="vendor-subscription-title">Your shop subscription</h2><p>Monthly subscription: <strong>GH₵100</strong>. Customer–vendor transactions remain direct.</p></div>
      <ShieldCheck size={24} aria-hidden="true" />
    </div>
    {error && <p className="form-message" role="alert">{error}</p>}
    {message && <p className="form-message is-success" role="status">{message}</p>}
    {status && <div className="form-grid">
      <div><small className="muted">Status</small><p><strong>{status.status === "trial" ? "30-day trial" : status.status === "active" ? "Active subscription" : "Expired"}</strong></p></div>
      <div><small className="muted">Days remaining</small><p><strong>{status.daysRemaining}</strong></p></div>
      <div><small className="muted">Current period ends</small><p><strong>{formatDate(status.currentPeriodEndAt)}</strong></p></div>
      {status.trialStartedAt && <div><small className="muted">Trial started</small><p><strong>{formatDate(status.trialStartedAt)}</strong></p></div>}
    </div>}
    <p className="muted"><CalendarClock size={15} style={{ verticalAlign: "middle" }} /> Renewals are verified with Paystack before subscription access is extended. A successful checkout returns you to a verification page.</p>
    <button type="button" className="button button-primary" onClick={() => void renew()} disabled={busy || !status?.canRenew}><CreditCard size={16}/>{busy ? "Opening secure checkout…" : status?.status === "active" ? "Renew subscription" : "Subscribe for GH₵100"}</button>
    <button type="button" className="button button-soft" onClick={() => void load()} disabled={busy}><RefreshCw size={15}/> Refresh status</button>
  </section>;
}
