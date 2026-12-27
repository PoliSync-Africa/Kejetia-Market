"use client";

import { useCallback, useEffect, useState } from "react";
import { CalendarClock, CreditCard, RefreshCw, ShieldCheck } from "lucide-react";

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
      }
      else setError(data.error || "Subscription status is unavailable.");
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
  if (!status && !error) return <section className="seller-review-panel" aria-live="polite">Loading subscription details…</section>;
  return <section className="seller-review-panel vendor-subscription-panel" aria-labelledby="vendor-subscription-title">
    <div className="page-title">
      <div><span className="section-kicker">VENDOR SUBSCRIPTION</span><h2 id="vendor-subscription-title">Your shop subscription</h2><p>Your 30-day free trial starts when your first listing is approved. After the trial, eligible vendors pay the introductory GH₵40 per month for three months, one month at a time; the standard price is then GH₵85 per month. The Annual Plan is GH₵960 per year. Paid promotions are charged separately. Customer–vendor transactions remain direct; there is no per-sale platform commission.</p></div>
      <ShieldCheck size={24} aria-hidden="true" />
    </div>
    {error && <p className="form-message" role="alert">{error}</p>}
    {status && <div className="form-grid">
      <div><small className="muted">Status</small><p><strong>{status.status === "awaiting_first_listing" ? "Free trial not started" : status.status === "trial" ? "30-day free trial" : status.status === "active" && status.transitionPeriod ? "30-day transition period" : status.status === "active" ? "Active subscription" : "Expired"}</strong></p></div>
      <div><small className="muted">Days remaining</small><p><strong>{status.daysRemaining}</strong></p></div>
      <div><small className="muted">Current period ends</small><p><strong>{formatDate(status.currentPeriodEndAt)}</strong></p></div>
      {status.trialStartedAt && <div><small className="muted">Trial started</small><p><strong>{formatDate(status.trialStartedAt)}</strong></p></div>}
    </div>}
    <p className="muted"><CalendarClock size={15} style={{ verticalAlign: "middle" }} /> Renewals are verified with Paystack before subscription access is extended. A successful checkout returns you to a verification page.</p>
    {status?.status === "awaiting_first_listing" && <p className="form-message" role="status">No payment is due. Your 30-day free trial begins on the day an administrator approves your first listing.</p>}
    <div className="form-grid" role="group" aria-label="Subscription plan">
      <label className="subscription-plan-option"><input type="radio" name="subscription-plan" value="monthly" checked={plan === "monthly"} onChange={() => setPlan("monthly")} disabled={busy}/><span className="subscription-plan-copy">{introductoryOffer
        ? <><strong>Introductory Offer — GH₵40/month for 3 months</strong><span>Regular price: GH₵85/month. Total for three months: GH₵120 instead of GH₵255. Save GH₵135 — 52.94% off over three successfully paid introductory months. Each month is a separate GH₵40 payment; {status?.introductory.monthsRemaining} introductory month(s) remaining. A missed month cannot be used later. The price is then GH₵85/month.</span></>
        : <><strong>Standard Monthly — GH₵85/month</strong><span>GH₵85 / 30 days. GH₵1,020 over 12 months.</span></>}</span></label>
      <label className="subscription-plan-option"><input type="radio" name="subscription-plan" value="yearly" checked={plan === "yearly"} onChange={() => setPlan("yearly")} disabled={busy}/><span className="subscription-plan-copy"><strong>Annual Plan — GH₵960/year</strong><span>Equivalent to GH₵80 per month. Standard monthly total: GH₵1,020 per year. Save GH₵60 — 5.88% off.</span></span></label>
    </div>
    {status && status.canRenew && <p className="muted" role="status">Next charge: <strong>GH₵{nextCharge.toLocaleString("en-GH")}</strong> for {plan === "yearly" ? "12 months" : "one month"}. Payment deadline: <strong>{status.daysRemaining > 0 ? formatDate(status.currentPeriodEndAt) : "now — your shop stays hidden until payment is verified"}</strong>. Renewal is manual: you choose and confirm every payment, and nothing is charged automatically.</p>}
    {status && status.daysRemaining > 0 && status.daysRemaining <= 7 && <p className="form-message" role="status">Renewal reminder: your {status.status === "trial" ? "free trial" : "subscription"} ends in {status.daysRemaining} day(s). Renew before expiry to keep your shop and listings visible.</p>}
    <label className="subscription-plan-option" style={{ display: "flex", alignItems: "flex-start", gap: 10, marginBlock: 12 }}><input type="checkbox" checked={autoRenewConsent} onChange={(event) => setAutoRenewConsent(event.target.checked)} disabled={busy} /><span><strong>Opt in to card auto-renewal (optional)</strong><span style={{ display: "block" }}>If you choose a bank card and Paystack confirms it supports reusable authorization, we will securely save the authorization for setup. Automatic charges are not enabled yet; you will not be charged again automatically until this feature is fully activated, and you can withdraw this preference before activation.</span></span></label>
    <button type="button" className="button button-primary" onClick={() => void renew()} disabled={busy || !status?.canRenew}><CreditCard size={16}/>{busy ? "Opening secure checkout…" : `Pay GH₵${nextCharge.toLocaleString("en-GH")} — ${plan === "yearly" ? "Annual Plan" : introductoryOffer ? "introductory month" : "Standard Monthly"}`}</button>
    {unresolvedReference && <div className="form-message" role="status">
      <p>The previous checkout has no resumable payment link. Verify its provider status before attempting another charge.</p>
      <button type="button" className="button button-primary" onClick={() => void verifyUnresolvedPayment()} disabled={busy}>
        <ShieldCheck size={16}/>{busy ? "Verifying previous payment…" : "Verify previous payment"}
      </button>
    </div>}
    <button type="button" className="button button-soft" onClick={() => void load()} disabled={busy}><RefreshCw size={15}/> Refresh status</button>
  </section>;
}
