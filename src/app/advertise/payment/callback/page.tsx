"use client";

import { Suspense, useEffect, useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { CheckCircle2, CircleAlert, LoaderCircle } from "lucide-react";

function CampaignPaymentResult() {
  const params = useSearchParams();
  const [state, setState] = useState<"checking" | "success" | "failed">("checking");
  const [message, setMessage] = useState("Verifying your campaign payment…");

  useEffect(() => {
    const campaignId = params.get("campaignId") || "";
    const reference = params.get("reference") || params.get("trxref") || "";
    if (!campaignId || !reference) {
      setState("failed");
      setMessage("The campaign or payment reference is missing. Open your advertiser dashboard and retry verification.");
      return;
    }
    let cancelled = false;
    void fetch("/api/advertising/payments/verify", {
      method: "POST",
      credentials: "same-origin",
      cache: "no-store",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ campaignId, reference }),
    }).then(async response => {
      const data = await response.json().catch(() => ({}));
      if (cancelled) return;
      if (!response.ok || data.paid !== true) throw new Error(data.error || data.message || "Campaign payment could not be verified.");
      setState("success");
      setMessage(data.message || "Your campaign payment has been verified.");
    }).catch(error => {
      if (cancelled) return;
      setState("failed");
      setMessage(error instanceof Error ? error.message : "Campaign payment verification failed.");
    });
    return () => { cancelled = true; };
  }, [params]);

  return <main className="app-page"><div className="app-shell"><section className="seller-review-panel" style={{ maxWidth: 680, margin: "48px auto", textAlign: "center" }}>
    {state === "checking" ? <LoaderCircle size={34} className="spin" aria-hidden="true" /> : state === "success" ? <CheckCircle2 size={36} aria-hidden="true" /> : <CircleAlert size={36} aria-hidden="true" />}
    <span className="section-kicker">CAMPAIGN PAYMENT</span>
    <h1>{state === "checking" ? "Verifying payment" : state === "success" ? "Payment confirmed" : "Payment not verified"}</h1>
    <p role="status" aria-live="polite">{message}</p>
    <p className="muted">Campaign payments are verified directly with the payment provider before the campaign is marked as paid.</p>
    <Link href="/advertise" className="button button-primary">Return to advertiser dashboard</Link>
  </section></div></main>;
}

export default function CampaignPaymentCallbackPage() {
  return <Suspense fallback={<main className="app-page"><div className="app-shell"><p>Loading payment result…</p></div></main>}>
    <CampaignPaymentResult />
  </Suspense>;
}
