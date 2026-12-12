"use client";

import { Suspense, useEffect, useRef, useState } from "react";
import { trackMarketplaceEvent } from "@/lib/analytics-client";
import { useSearchParams } from "next/navigation";
import Link from "next/link";
import { CheckCircle2, XCircle } from "lucide-react";

function PaymentCallbackContent() {
  const params = useSearchParams();
  const [state, setState] = useState("Verifying your payment…");
  const purchaseTracked = useRef(false);

  useEffect(() => {
    const orderId = params.get("orderId") || "";
    const campaignId = params.get("campaignId") || "";
    const reference = params.get("reference") || params.get("trxref") || params.get("tx_ref") || "";


    if (!reference) {
      setState("No payment reference was received.");
      return;
    }

    const provider = params.get("provider") === "flutterwave" ? "flutterwave" : "paystack";
    const verifyUrl = campaignId
      ? "/api/advertising/payments/verify"
      : provider === "flutterwave"
        ? "/api/payments/flutterwave/verify"
        : "/api/payments/paystack/verify";
    fetch(verifyUrl, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(campaignId ? { campaignId, reference } : { orderId, reference })
    })
      .then(async (response) => {
        const payload = await response.json().catch(() => ({}));
        if (!response.ok) throw new Error(payload.error || "Payment could not be verified.");
        if (!campaignId && payload.paid === true && !purchaseTracked.current) {
          purchaseTracked.current = true;
          void trackMarketplaceEvent("purchase");
        }
        setState(campaignId ? (payload.message || "Payment verified. Your campaign payment is confirmed.") : "Payment verified. Your order is now paid and ready for fulfilment.");
      })
      .catch((error: unknown) => {
        setState(error instanceof Error ? error.message : "Payment verification failed.");
      });
  }, [params]);

  const success = state.startsWith("Payment verified") || state.startsWith("Payment verified.");

  return (
    <div className="app-shell">
      <div className="callback-card">
        {success ? <CheckCircle2 size={52} /> : <XCircle size={52} />}
        <h1>{success ? "Payment confirmed" : "Payment verification"}</h1>
        <p>{state}</p>
        <div className="account-actions">
          <Link href={params.get("campaignId") ? "/advertise" : "/orders"} className="button button-primary">{params.get("campaignId") ? "Open advertiser dashboard" : "View my orders"}</Link>
          <Link href="/" className="button button-soft">Continue shopping</Link>
        </div>
      </div>
    </div>
  );
}

export default function CheckoutCallbackPage() {
  return (
    <main className="app-page">
      <Suspense fallback={<div className="app-shell"><div className="loading-card">Loading payment result…</div></div>}>
        <PaymentCallbackContent />
      </Suspense>
    </main>
  );
}
