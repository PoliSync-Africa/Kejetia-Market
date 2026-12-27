"use client";

import { useCallback, useEffect, useState } from "react";
import { CalendarClock, CheckCircle2, CreditCard, RefreshCw, ShieldCheck } from "lucide-react";
import "./VendorSubscriptionPanel.css";

type SubscriptionStatus = {
  status: "awaiting_first_listing" | "trial" | "active" | "expired";
  currency: string;
  monthlyPriceGhs: number;
  monthlyPricingTier: "introductory" | "standard";
  standardMonthlyPriceGhs: number;
  introductoryMonthlyPriceGhs: number;
  yearlyPriceGhs: number;
  introductory: { eligible: boolean; monthsPaid: number; monthsRemaining: number; totalMonths: number };
  plan: "monthly" | "yearly" | null;
  transitionPeriod: boolean;
  renewalReminderDays: number;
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

function money(value: number) {
  return `GH₵${value.toLocaleString("en-GH")}`;
}

export default function VendorSubscriptionPanel() {
  const [status, setStatus] = useState<SubscriptionStatus | null>(null);
  const [busy, setBusy] = useState(false);
  const [plan, setPlan] = useState<"monthly" | "yearly">("monthly");
  const [autoRenewConsent, setAutoRenewConsent] = useState(false);
  const [error, setError] = useState("");
  const [unresolvedReference, setUnresolvedReference] = useState("");

  const load = useCallback(async () => {
    try {
      const response = await fetch("/api/seller/subscription/status", { credentials: "same-origin", cache: "no-store" });
      const data = await response.json().catch(() => ({}));
      if (response.ok) {
        const nextStatus = data as SubscriptionStatus;
        setStatus(nextStatus);
        if (nextStatus.plan === "yearly" || nextStatus.plan === "monthly") setPlan(nextStatus.plan);
      } else setError(data.error || "Subscription status is unavailable.");
    } catch {
      setError("Subscription status is temporarily unavailable.");
    }
  }, []);

  useEffect(() => { void load(); }, [load]);

  async function renew() {
    setBusy(true);
    setError("");
    try {
      const response = await fetch("/api/seller/subscription/initialize", {
        method: "POST", credentials: "same-origin", cache: "no-store",
        headers: { "Content-Type": "application/json" }, body: JSON.stringify({ plan, autoRenewConsent })
      });
      const data = await response.json().catch(() => ({}));
      if (!response.ok || typeof data.authorizationUrl !== "string") {
        if (typeof data.reference === "string" && data.reference) setUnresolvedReference(data.reference);
        throw new Error(data.error || "Could not start Paystack checkout.");
      }
      setUnresolvedReference("");
      window.location.assign(data.authorizationUrl);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not start Paystack checkout.");
      setBusy(false);
    }
  }

  async function verifyUnresolvedPayment() {
    if (!unresolvedReference) return;
    setBusy(true);
    setError("");
    try {
      const response = await fetch("/api/seller/subscription/verify", {
        method: "POST", credentials: "same-origin", cache: "no-store",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ reference: unresolvedReference })
      });
      const data = await response.json().catch(() => ({}));
      if (data.paid === true) {
        setUnresolvedReference("");
        setError(data.message || "Payment verified. Your subscription has been updated.");
        await load();
        return;
      }
      if (data.terminal === true && (data.status === "failed" || data.status === "abandoned")) {
        setUnresolvedReference("");
        setError("The previous checkout is confirmed " + data.status + ". You can now start a new checkout.");
        return;
      }
      throw new Error(data.message || data.error || "Paystack has not confirmed a terminal outcome. Keep this checkout unresolved and try verification again later.");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not verify the earlier payment.");
    } finally {
      setBusy(false);
    }
  }

  const introductoryOffer = status?.monthlyPricingTier === "introductory";
  const nextCharge = plan === "yearly" ? (status?.yearlyPriceGhs ?? 960) : (status?.monthlyPriceGhs ?? 85);
  if (!status && !error) return <section className="seller-review-panel vendor-subscription-panel vendor-subscription-loading" aria-live="polite"><span className="vendor-subscription-spinner" />Loading your subscription details…</section>;

  const statusLabel = status?.status === "awaiting_first_listing" ? "Free trial not started" : status?.status === "trial" ? "30-day free trial" : status?.status === "active" && status.transitionPeriod ? "Transition period" : status?.status === "active" ? "Active subscription" : "Expired";

  return <section className="seller-review-panel vendor-subscription-panel" aria-labelledby="vendor-subscription-title">
    <header className="vendor-subscription-heading">
      <div>
        <span className="vendor-subscription-eyebrow">VENDOR ACCOUNT</span>
        <h2 id="vendor-subscription-title">Shop subscription</h2>
        <p>Manage your plan, review your renewal dates and keep your shop visible. Your 30-day free trial begins when your first listing is approved.</p>
      </div>
      <span className="vendor-subscription-shield" aria-hidden="true"><ShieldCheck size={25} /></span>
    </header>

    {error && <p className="vendor-subscription-alert" role="alert">{error}</p>}

    {status && <div className="vendor-subscription-overview" aria-label="Subscription overview">
      <div className="vendor-subscription-stat vendor-subscription-stat-status">
        <span>Subscription status</span>
        <strong>{statusLabel}</strong>
      </div>
      <div className="vendor-subscription-stat">
        <span>Days remaining</span>
        <strong>{status.daysRemaining}</strong>
      </div>
      <div className="vendor-subscription-stat">
        <span>Current period ends</span>
        <strong>{formatDate(status.currentPeriodEndAt)}</strong>
      </div>
      {status.trialStartedAt && <div className="vendor-subscription-stat">
        <span>Trial started</span>
        <strong>{formatDate(status.trialStartedAt)}</strong>
      </div>}
    </div>}

    {status?.status === "awaiting_first_listing" && <div className="vendor-subscription-note" role="status"><CheckCircle2 size={18} /><p><strong>You’re all set to get started.</strong><span>No payment is due now. Your 30-day free trial begins when an administrator approves your first listing.</span></p></div>}

    <div className="vendor-subscription-section-heading">
      <div><span>CHOOSE YOUR PLAN</span><h3>Simple, transparent pricing</h3></div>
      <small>Secure payments by Paystack</small>
    </div>

    <div className="vendor-subscription-plans" role="group" aria-label="Subscription plan">
      <label className={`vendor-subscription-plan ${plan === "monthly" ? "is-selected" : ""}`}>
        <input type="radio" name="subscription-plan" value="monthly" checked={plan === "monthly"} onChange={() => setPlan("monthly")} disabled={busy} />
        <span className="vendor-subscription-plan-body">
          <span className="vendor-subscription-plan-name">Monthly plan</span>
          <strong className="vendor-subscription-price">{introductoryOffer ? "GH₵40" : "GH₵85"}<small>/ month</small></strong>
          {introductoryOffer
            ? <span className="vendor-subscription-plan-detail">Introductory Offer — GH₵40/month for 3 months. Total for three months: GH₵120 instead of GH₵255. Save GH₵135 — 52.94% off. {status?.introductory.monthsRemaining} introductory month(s) remaining, then GH₵85/month.</span>
            : <span className="vendor-subscription-plan-detail">Flexible monthly renewal at the standard rate.</span>}
          <span className="vendor-subscription-plan-foot">Billed monthly</span>
        </span>
      </label>

      <label className={`vendor-subscription-plan ${plan === "yearly" ? "is-selected" : ""}`}>
        <input type="radio" name="subscription-plan" value="yearly" checked={plan === "yearly"} onChange={() => setPlan("yearly")} disabled={busy} />
        <span className="vendor-subscription-plan-body">
          <span className="vendor-subscription-plan-name">Annual Plan — GH₵960/year <em>Save GH₵60 — 5.88% off</em></span>
          <strong className="vendor-subscription-price">GH₵960<small>/ year</small></strong>
          <span className="vendor-subscription-plan-detail">Equivalent to GH₵80 per month, compared with GH₵1,020 at the standard monthly rate.</span>
          <span className="vendor-subscription-plan-foot">One payment for 12 months</span>
        </span>
      </label>
    </div>

    {status && status.canRenew && <div className="vendor-subscription-checkout-summary">
      <div><span>Amount due</span><strong>{money(nextCharge)}</strong></div>
      <p>For {plan === "yearly" ? "12 months" : "one month"}. Payment deadline: <strong>{status.daysRemaining > 0 ? formatDate(status.currentPeriodEndAt) : "now — your shop stays hidden until payment is verified"}</strong>.</p>
    </div>}

    {status && status.daysRemaining > 0 && status.daysRemaining <= 7 && <p className="vendor-subscription-alert" role="status">Renewal reminder: your {status.status === "trial" ? "free trial" : "subscription"} ends in {status.daysRemaining} day(s). Renew before expiry to keep your shop and listings visible.</p>}

    <label className="vendor-subscription-consent">
      <input type="checkbox" checked={autoRenewConsent} onChange={(event) => setAutoRenewConsent(event.target.checked)} disabled={busy} />
      <span><strong>Optional: register interest in card auto-renewal</strong><small>Automatic charges are not enabled; nothing is charged automatically. You will not be charged again automatically unless this feature is fully activated and you provide the required consent.</small></span>
    </label>

    <div className="vendor-subscription-actions">
      <button type="button" className="button button-primary vendor-subscription-pay" onClick={() => void renew()} disabled={busy || !status?.canRenew}><CreditCard size={17}/>{busy ? "Opening secure checkout…" : `Pay ${money(nextCharge)}`}</button>
      <button type="button" className="button button-soft vendor-subscription-refresh" onClick={() => void load()} disabled={busy}><RefreshCw size={15}/> Refresh status</button>
    </div>

    {unresolvedReference && <div className="vendor-subscription-alert" role="status"><p>The previous checkout has no resumable payment link. Verify its provider status before attempting another charge.</p><button type="button" className="button button-primary" onClick={() => void verifyUnresolvedPayment()} disabled={busy}><ShieldCheck size={16}/>{busy ? "Verifying previous payment…" : "Verify previous payment"}</button></div>}

    <footer className="vendor-subscription-footer"><CalendarClock size={16}/><span>Renewals are verified with Paystack before access is extended. Paid promotions are charged separately. Buyers continue to pay vendors directly; no per-sale platform commission applies.</span></footer>
  </section>;
}
