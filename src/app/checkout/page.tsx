"use client";

import { Suspense, useEffect, useState } from "react";
import { useSearchParams } from "next/navigation";
import Link from "next/link";
import { ArrowLeft, CreditCard, ExternalLink, ShieldCheck } from "lucide-react";

type OrderSummary = {
  subtotal: number;
  platformFee: number;
  feeRatePercent: number;
  sellerNet: number;
  deliveryFee: number;
  total: number;
  currency: string;
  status: string;
  paid: boolean;
};

function CheckoutContent() {
  const params = useSearchParams();
  const orderId = params.get("orderId") || "";
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState<string | null>(null);
  const [summary, setSummary] = useState<OrderSummary | null>(null);
  const [summaryLoading, setSummaryLoading] = useState(true);

  useEffect(() => {
    let active = true;
    if (!orderId) {
      setMessage("Order reference is missing.");
      setSummaryLoading(false);
      return;
    }
    fetch(`/api/orders/${encodeURIComponent(orderId)}/summary`, { cache: "no-store" })
      .then(async (response) => {
        const payload = await response.json().catch(() => ({}));
        if (!response.ok) throw new Error(payload.error || "Unable to load order summary.");
        if (active) setSummary(payload as OrderSummary);
      })
      .catch((error: unknown) => {
        if (active) setMessage(error instanceof Error ? error.message : "Unable to load order summary.");
      })
      .finally(() => { if (active) setSummaryLoading(false); });
    return () => { active = false; };
  }, [orderId]);

  const money = (value: number) =>
    new Intl.NumberFormat("en-GH", { style: "currency", currency: "GHS" }).format(value || 0);

  async function start(provider: "paystack" | "flutterwave") {
    setBusy(provider);
    setMessage("");
    try {
      const response = await fetch(`/api/payments/${provider}/initialize`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ orderId })
      });
      const data = await response.json().catch(() => ({}));
      setBusy(null);
      if (!response.ok) {
        setMessage(data.error || "Unable to initialize payment.");
        return;
      }
      const redirectUrl = data.authorizationUrl || data.checkoutUrl;
      if (typeof redirectUrl !== "string" || !redirectUrl) {
        setMessage("The payment provider did not return a checkout URL.");
        return;
      }
      window.location.assign(redirectUrl);
    } catch {
      setBusy(null);
      setMessage("Unable to reach the payment service.");
    }
  }

  return (
    <div className="checkout-landing">
      <div className="secure-panel">
        <ShieldCheck size={40} />
        <span className="section-kicker">SECURE CHECKOUT</span>
        <h1>Choose how you want to pay.</h1>
        <p>Review your order before payment. The buyer pays the merchandise subtotal plus delivery; Kejetia Market Online Shopping Mall deducts its 3.7% commission from seller proceeds after successful payment.</p>

        {summaryLoading ? <div className="loading-card">Loading your order total…</div> : summary ? (
          <section className="dashboard-card checkout-fee-summary" aria-label="Order total breakdown">
            <h2>Order summary</h2>
            <div className="finance-row"><span>Merchandise subtotal</span><strong>{money(summary.subtotal)}</strong></div>
            <div className="finance-row"><span>Platform commission (deducted from seller)</span><strong>{money(summary.platformFee)}</strong></div>
            <div className="finance-row"><span>Seller proceeds after commission</span><strong>{money(summary.sellerNet)}</strong></div>
            {summary.deliveryFee > 0 && <div className="finance-row"><span>Delivery</span><strong>{money(summary.deliveryFee)}</strong></div>}
            <div className="finance-row finance-total"><span>Total to pay</span><strong>{money(summary.total)}</strong></div>
            <small className="checkout-note">The commission is not added to your bill. It is recorded as platform revenue and deducted from seller proceeds. Actual seller payouts require a configured payout process.</small>
          </section>
        ) : null}

        <div className="provider-buttons">
          <button
            className="payment-provider paystack"
            disabled={!orderId || Boolean(busy) || summaryLoading || !summary || summary.paid}
            onClick={() => start("paystack")}
          >
            <CreditCard size={19} />
            <span>
              <b>{busy === "paystack" ? "Opening Paystack…" : "Pay with Paystack"}</b>
              <small>Card, bank and supported local channels</small>
            </span>
            <ExternalLink size={16} />
          </button>

          <button
            className="payment-provider"
            disabled={!orderId || Boolean(busy) || summaryLoading || !summary || summary.paid}
            onClick={() => start("flutterwave")}
          >
            <CreditCard size={19} />
            <span>
              <b>{busy === "flutterwave" ? "Opening Flutterwave…" : "Pay with Flutterwave"}</b>
              <small>Cards and supported regional methods</small>
            </span>
            <ExternalLink size={16} />
          </button>
        </div>

        {summary?.paid && <div className="form-message" role="status">This order is already paid.</div>}
        {message && <div className="form-message" role="alert">{message}</div>}
        <small className="checkout-note">Never share your card PIN, OTP or payment credentials with Kejetia Market Online Shopping Mall support staff.</small>
      </div>
    </div>
  );
}

export default function CheckoutPage() {
  return (
    <main className="app-page">
      <div className="app-shell">
        <Link className="back-link" href="/orders"><ArrowLeft size={16} /> Back to orders</Link>
        <Suspense fallback={<div className="loading-card">Preparing secure checkout…</div>}>
          <CheckoutContent />
        </Suspense>
      </div>
    </main>
  );
}
