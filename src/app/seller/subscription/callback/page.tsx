"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { CheckCircle2, CircleAlert, LoaderCircle } from "lucide-react";

export default function VendorSubscriptionCallbackPage() {
  const [state, setState] = useState<"checking" | "success" | "failed">("checking");
  const [message, setMessage] = useState("Verifying your payment directly with Paystack…");

  useEffect(() => {
    const reference = new URLSearchParams(window.location.search).get("reference") || "";
    if (!reference) {
      setState("failed");
      setMessage("The payment reference is missing. Open your Vendor Centre and retry verification.");
      return;
    }
    let cancelled = false;
    void fetch("/api/seller/subscription/verify", {
      method: "POST", credentials: "same-origin", cache: "no-store",
      headers: { "Content-Type": "application/json" }, body: JSON.stringify({ reference })
    }).then(async response => {
      const data = await response.json().catch(() => ({}));
      if (cancelled) return;
      if (!response.ok || data.paid !== true) throw new Error(data.error || data.message || "Paystack has not confirmed the payment.");
      setState("success");
      setMessage("Your payment is verified. Your vendor subscription period has been updated.");
    }).catch(error => {
      if (cancelled) return;
      setState("failed");
      setMessage(error instanceof Error ? error.message : "Payment verification failed. Retry from your Vendor Centre.");
    });
    return () => { cancelled = true; };
  }, []);

  return <main className="app-page"><div className="app-shell"><section className="seller-review-panel" style={{ maxWidth: 680, margin: "48px auto", textAlign: "center" }}>
    {state === "checking" ? <LoaderCircle size={34} className="spin" aria-hidden="true" /> : state === "success" ? <CheckCircle2 size={36} aria-hidden="true" /> : <CircleAlert size={36} aria-hidden="true" />}
    <span className="section-kicker">VENDOR SUBSCRIPTION</span>
    <h1>{state === "checking" ? "Verifying payment" : state === "success" ? "Subscription updated" : "Payment not verified"}</h1>
    <p role="status" aria-live="polite">{message}</p>
    <p className="muted">Kejetia never activates a paid subscription from a browser redirect alone. Payment status is checked server-to-server.</p>
    <Link href="/seller" className="button button-primary">Return to Vendor Centre</Link>
  </section></div></main>;
}
