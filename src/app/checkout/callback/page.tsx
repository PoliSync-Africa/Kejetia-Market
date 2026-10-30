"use client";

import { Suspense, useEffect, useState } from "react";
import { useSearchParams } from "next/navigation";
import Link from "next/link";
import { CheckCircle2, XCircle } from "lucide-react";

function formatEstimatedReadyWindow(window?: { startAt?: string | Date; endAt?: string | Date }) {
  if (!window?.startAt || !window?.endAt) return "";
  const formatter = new Intl.DateTimeFormat("en-GH", { timeZone: "Africa/Accra", weekday: "short", day: "numeric", month: "short", hour: "numeric", minute: "2-digit", hour12: true });
  const start = new Date(window.startAt);
  const end = new Date(window.endAt);
  if (!Number.isFinite(start.getTime()) || !Number.isFinite(end.getTime())) return "";
  return `${formatter.format(start)} – ${formatter.format(end)}`;
}

function PaymentCallbackContent() {
  const params = useSearchParams();
  const [state, setState] = useState("Verifying your payment…");

  useEffect(() => {
    const orderId = params.get("orderId") || "";
    const campaignId = params.get("campaignId") || "";
    const reference = params.get("reference") || params.get("trxref") || params.get("tx_ref") || "";


    if (!reference) {
      setState("No payment reference was received.");
      return;
    }

    const verifyUrl = campaignId ? "/api/advertising/payments/verify" : "/api/payments/paystack/verify";
    fetch(verifyUrl, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(campaignId ? { campaignId, reference } : { orderId, reference })
    })
      .then(async (response) => {
        const payload = await response.json().catch(() => ({}));
        if (!response.ok) throw new Error(payload.error || "Payment could not be verified.");
        if (campaignId) {
          setState(payload.message || "Payment verified. Your campaign payment is confirmed.");
        } else {
          const estimate = formatEstimatedReadyWindow(payload.estimatedReadyWindow);
          setState(estimate
            ? `Payment verified. Your order is being prepared. Estimated order-ready window: ${estimate} (Ghana time). This is a preparation estimate, not a delivery promise.`
            : "Payment verified. Your payment is confirmed and your order is being prepared. Check your orders page for updates.");
        }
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
