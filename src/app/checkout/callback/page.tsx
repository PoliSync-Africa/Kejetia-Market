"use client";

import { Suspense, useEffect, useState } from "react";
import { useSearchParams } from "next/navigation";
import Link from "next/link";
import { CheckCircle2, XCircle } from "lucide-react";

function PaymentCallbackContent() {
  const params = useSearchParams();
  const [state, setState] = useState("Verifying your payment…");

  useEffect(() => {
    const orderId = params.get("orderId") || "";
    const reference = params.get("reference") || params.get("trxref") || params.get("tx_ref") || "";
    const provider = reference.startsWith("KMFLW") ? "flutterwave" : "paystack";

    if (!reference) {
      setState("No payment reference was received.");
      return;
    }

    fetch(`/api/payments/${provider}/verify`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ orderId, reference })
    })
      .then(async (response) => {
        const payload = await response.json().catch(() => ({}));
        if (!response.ok) throw new Error(payload.error || "Payment could not be verified.");
        setState("Payment verified. Your items are about to be delivered. You can follow delivery updates in Item Tracking.");
      })
      .catch((error: unknown) => {
        setState(error instanceof Error ? error.message : "Payment verification failed.");
      });
  }, [params]);

  const success = state.startsWith("Payment verified");

  return (
    <div className="app-shell">
      <div className="callback-card">
        {success ? <CheckCircle2 size={52} /> : <XCircle size={52} />}
        <h1>{success ? "Payment confirmed" : "Payment verification"}</h1>
        <p>{state}</p>
        <div className="account-actions">
          <Link href="/orders" className="button button-primary">View my orders</Link>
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
