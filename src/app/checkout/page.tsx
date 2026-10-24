"use client";

import { Suspense, useState } from "react";
import { useSearchParams } from "next/navigation";
import Link from "next/link";
import { ArrowLeft, CreditCard, ExternalLink, ShieldCheck } from "lucide-react";

function CheckoutContent() {
  const params = useSearchParams();
  const orderId = params.get("orderId") || "";
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState<string | null>(null);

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
        <p>Payment is initiated on the Kejetia server and verified again before the order becomes payable or fulfilment begins.</p>

        <div className="provider-buttons">
          <button
            className="payment-provider paystack"
            disabled={!orderId || Boolean(busy)}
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
            disabled={!orderId || Boolean(busy)}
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

        {message && <div className="form-message" role="alert">{message}</div>}
        <small className="checkout-note">Never share your card PIN, OTP or payment credentials with Kejetia Market support staff.</small>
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
