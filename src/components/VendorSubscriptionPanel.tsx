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

type Plan = "trial" | "introductory" | "business" | "yearly";

function formatDate(value: string | null) {
  if (!value) return "Not available";
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? "Not available" : date.toLocaleDateString("en-GH", { year: "numeric", month: "short", day: "numeric" });
}
function money(value: number) { return `GH₵${value.toLocaleString("en-GH")}`; }

export default function VendorSubscriptionPanel() {
  const [status, setStatus] = useState<SubscriptionStatus | null>(null);
  const [busy, setBusy] = useState(false);
  const [plan, setPlan] = useState<Plan>("trial");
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
        if (nextStatus.plan === "yearly") setPlan("yearly");
        else if (nextStatus.plan === "monthly" && nextStatus.monthlyPricingTier === "introductory") setPlan("introductory");
        else if (nextStatus.plan === "monthly") setPlan("business");
        else if (nextStatus.status === "awaiting_first_listing" || nextStatus.status === "trial") setPlan("trial");
        else setPlan("business");
      } else setError(data.error || "Subscription status is unavailable.");
    } catch { setError("Subscription status is temporarily unavailable."); }
  }, []);
  useEffect(() => { void load(); }, [load]);

  async function renew() {
    if (plan === "trial") return;
    setBusy(true); setError("");
    try {
      const requestedPlan = plan === "yearly" ? "yearly" : plan === "business" ? "business" : "monthly";
      const response = await fetch("/api/seller/subscription/initialize", {
        method: "POST", credentials: "same-origin", cache: "no-store",
        headers: { "Content-Type": "application/json" }, body: JSON.stringify({ plan: requestedPlan, autoRenewConsent })
      });
      const data = await response.json().catch(() => ({}));
      if (!response.ok || typeof data.authorizationUrl !== "string") {
        if (typeof data.reference === "string" && data.reference) setUnresolvedReference(data.reference);
        throw new Error(data.error || "Could not start Paystack checkout.");
      }
      setUnresolvedReference(""); window.location.assign(data.authorizationUrl);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not start Paystack checkout."); setBusy(false);
    }
  }

  async function verifyUnresolvedPayment() {
    if (!unresolvedReference) return;
    setBusy(true); setError("");
    try {
      const response = await fetch("/api/seller/subscription/verify", {
        method: "POST", credentials: "same-origin", cache: "no-store",
        headers: { "Content-Type": "application/json" }, body: JSON.stringify({ reference: unresolvedReference })
      });
      const data = await response.json().catch(() => ({}));
      if (data.paid === true) { setUnresolvedReference(""); setError(data.message || "Payment verified. Your subscription has been updated."); await load(); return; }
      if (data.terminal === true && (data.status === "failed" || data.status === "abandoned")) {
        setUnresolvedReference(""); setError("The previous checkout is confirmed " + data.status + ". You can now start a new checkout."); return;
      }
      throw new Error(data.message || data.error || "Paystack has not confirmed a terminal outcome. Keep this checkout unresolved and try verification again later.");
    } catch (err) { setError(err instanceof Error ? err.message : "Could not verify the earlier payment."); }
    finally { setBusy(false); }
  }

  const selectedAmount = plan === "yearly" ? 960 : plan === "business" ? 85 : plan === "introductory" ? 45 : 0;
  const introductoryEligible = status?.introductory.eligible === true;
  if (!status && !error) return <section className="seller-review-panel vendor-subscription-panel vendor-subscription-loading" aria-live="polite"><span className="vendor-subscription-spinner" />Loading your subscription details…</section>;
  const statusLabel = status?.status === "awaiting_first_listing" ? "Free trial not started" : status?.status === "trial" ? "30-day free trial" : status?.status === "active" && status.transitionPeriod ? "Transition period" : status?.status === "active" ? "Active subscription" : "Expired";

  return <section className="seller-review-panel vendor-subscription-panel" aria-labelledby="vendor-subscription-title">
    <header className="vendor-subscription-heading"><div>
      <span className="vendor-subscription-eyebrow">VENDOR ACCOUNT</span><h2 id="vendor-subscription-title">Shop subscription</h2>
      <p>Choose the plan that suits your shop. Your 30-day free trial starts when your first listing is approved.</p>
    </div><span className="vendor-subscription-shield" aria-hidden="true"><ShieldCheck size={25} /></span></header>
    {error && <p className="vendor-subscription-alert" role="alert">{error}</p>}
    {status && <div className="vendor-subscription-overview" aria-label="Subscription overview">
      <div className="vendor-subscription-stat vendor-subscription-stat-status"><span>Subscription status</span><strong>{statusLabel}</strong></div>
      <div className="vendor-subscription-stat"><span>Days remaining</span><strong>{status.daysRemaining}</strong></div>
      <div className="vendor-subscription-stat"><span>Current period ends</span><strong>{formatDate(status.currentPeriodEndAt)}</strong></div>
      {status.trialStartedAt && <div className="vendor-subscription-stat"><span>Trial started</span><strong>{formatDate(status.trialStartedAt)}</strong></div>}
    </div>}
    {status?.status === "awaiting_first_listing" && <div className="vendor-subscription-note" role="status"><CheckCircle2 size={18}/><p><strong>Your free trial costs GH₵0.</strong><span>Submit your first listing. The 30-day trial begins automatically when that listing is approved; no payment is due now.</span></p></div>}
    <div className="vendor-subscription-section-heading"><div><span>CHOOSE YOUR PLAN</span><h3>Simple, transparent pricing</h3></div><small>Secure payments by Paystack</small></div>
    <div className="vendor-subscription-plans" role="radiogroup" aria-label="Subscription plan">
      <label className={`vendor-subscription-plan ${plan === "trial" ? "is-selected" : ""}`}>
        <input type="radio" name="subscription-plan" value="trial" checked={plan === "trial"} onChange={() => setPlan("trial")} disabled={busy}/>
        <span className="vendor-subscription-plan-body"><span className="vendor-subscription-plan-name">Free trial</span><strong className="vendor-subscription-price">GH₵0<small>/ 30 days</small></strong><span className="vendor-subscription-plan-detail">Start at no cost. Your 30-day trial activates when your first listing is approved.</span><span className="vendor-subscription-plan-foot">No payment required</span></span>
      </label>
      <label className={`vendor-subscription-plan ${plan === "introductory" ? "is-selected" : ""} ${!introductoryEligible ? "is-unavailable" : ""}`}>
        <input type="radio" name="subscription-plan" value="introductory" checked={plan === "introductory"} onChange={() => setPlan("introductory")} disabled={busy || !introductoryEligible}/>
        <span className="vendor-subscription-plan-body"><span className="vendor-subscription-plan-name">Introductory plan</span><strong className="vendor-subscription-price">GH₵45<small>/ month × 3 months</small></strong><span className="vendor-subscription-plan-detail">Three monthly payments of GH₵45, then the Business plan rate of GH₵85/month. {status?.introductory.monthsRemaining ?? 3} introductory month(s) available.</span><span className="vendor-subscription-plan-foot">Billed monthly · GH₵45 per month</span></span>
      </label>
      <label className={`vendor-subscription-plan ${plan === "business" ? "is-selected" : ""}`}>
        <input type="radio" name="subscription-plan" value="business" checked={plan === "business"} onChange={() => setPlan("business")} disabled={busy}/>
        <span className="vendor-subscription-plan-body"><span className="vendor-subscription-plan-name">Business plan</span><strong className="vendor-subscription-price">GH₵85<small>/ month</small></strong><span className="vendor-subscription-plan-detail">Full business subscription at the standard monthly rate.</span><span className="vendor-subscription-plan-foot">Billed monthly</span></span>
      </label>
      <label className={`vendor-subscription-plan ${plan === "yearly" ? "is-selected" : ""}`}>
        <input type="radio" name="subscription-plan" value="yearly" checked={plan === "yearly"} onChange={() => setPlan("yearly")} disabled={busy}/>
        <span className="vendor-subscription-plan-body"><span className="vendor-subscription-plan-name">Annual plan</span><strong className="vendor-subscription-price">GH₵960<small>/ year</small></strong><span className="vendor-subscription-plan-detail">One payment for 12 months. Equivalent to GH₵80 per month.</span><span className="vendor-subscription-plan-foot">Billed annually</span></span>
      </label>
    </div>
    {status && status.canRenew && plan !== "trial" && <div className="vendor-subscription-checkout-summary"><div><span>Amount due</span><strong>{money(selectedAmount)}</strong></div><p>For {plan === "yearly" ? "12 months" : "one month"}. Payment deadline: <strong>{status.daysRemaining > 0 ? formatDate(status.currentPeriodEndAt) : "now — your shop stays hidden until payment is verified"}</strong>.</p></div>}
    {status && status.daysRemaining > 0 && status.daysRemaining <= 7 && <p className="vendor-subscription-alert" role="status">Renewal reminder: your {status.status === "trial" ? "free trial" : "subscription"} ends in {status.daysRemaining} day(s). Renew before expiry to keep your shop and listings visible.</p>}
    <label className="vendor-subscription-consent"><input type="checkbox" checked={autoRenewConsent} onChange={(event) => setAutoRenewConsent(event.target.checked)} disabled={busy}/><span><strong>Optional: register interest in card auto-renewal</strong><small>Automatic charges are not enabled; nothing is charged automatically. You will not be charged again automatically unless this feature is fully activated and you provide the required consent.</small></span></label>
    <div className="vendor-subscription-actions">
      {status?.status === "awaiting_first_listing" ? <a className="button button-primary vendor-subscription-pay" href="/seller?section=listings">Add your first listing · GH₵0</a> : status?.status === "trial" && plan === "trial" ? <a className="button button-primary vendor-subscription-pay" href="/seller?section=listings">Manage listings</a> : plan !== "trial" && status ? <button type="button" className="button button-primary vendor-subscription-pay" onClick={() => void renew()} disabled={busy || !status.canRenew}><CreditCard size={17}/>{busy ? "Opening secure checkout…" : `Pay ${money(selectedAmount)}`}</button> : <button type="button" className="button button-primary vendor-subscription-pay" disabled>Subscription status unavailable</button>}
      <button type="button" className="button button-soft vendor-subscription-refresh" onClick={() => void load()} disabled={busy}><RefreshCw size={15}/> Refresh status</button>
    </div>
    {unresolvedReference && <div className="vendor-subscription-alert" role="status"><p>The previous checkout has no resumable payment link. Verify its provider status before attempting another charge.</p><button type="button" className="button button-primary" onClick={() => void verifyUnresolvedPayment()} disabled={busy}><ShieldCheck size={16}/>{busy ? "Verifying previous payment…" : "Verify previous payment"}</button></div>}
    <footer className="vendor-subscription-footer"><CalendarClock size={16}/><span>Renewals are verified with Paystack before access is extended. Paid promotions are charged separately. Buyers continue to pay vendors directly; no per-sale platform commission applies.</span></footer>
  </section>;
}
