"use client";

import { Suspense, useEffect, useState } from "react";
import { useSearchParams } from "next/navigation";
import Link from "next/link";
import { CheckCircle2, CircleAlert, LoaderCircle } from "lucide-react";

function GuestOrderAccessContent() {
  const params = useSearchParams();
  const orderId = params.get("orderId") || "";
  const [message, setMessage] = useState("Validating your secure order link…");
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    let active = true;
    const token = window.location.hash.slice(1);
    if (!/^[a-f\d]{24}$/i.test(orderId) || !/^[A-Za-z0-9_-]{43}$/.test(token)) {
      window.history.replaceState(null, "", "/guest-order?orderId=" + encodeURIComponent(orderId));
      setFailed(true);
      setMessage("This order-access link is invalid. Open the most recent Kejetia Market order email.");
      return () => { active = false; };
    }

    fetch("/api/guest/orders/access", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      credentials: "same-origin",
      cache: "no-store",
      body: JSON.stringify({ orderId, token })
    }).then(async (response) => {
      const data = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(data.error || "This order-access link is invalid or expired.");
      if (!active) return;
      window.history.replaceState(null, "", "/guest-order?orderId=" + encodeURIComponent(orderId));
      setMessage("Your order access is verified. Opening your order…");
      window.location.replace("/checkout?orderId=" + encodeURIComponent(orderId) + "&guest=1");
    }).catch((error: unknown) => {
      if (!active) return;
      window.history.replaceState(null, "", "/guest-order?orderId=" + encodeURIComponent(orderId));
      setFailed(true);
      setMessage(error instanceof Error ? error.message : "This order-access link could not be verified.");
    });
    return () => { active = false; };
  }, [orderId]);

  return (
    <main className="app-page">
      <div className="app-shell">
        <section className="account-card" role="status" aria-live="polite">
          {failed ? <CircleAlert size={34} /> : message.startsWith("Your order access is verified") ? <CheckCircle2 size={34} /> : <LoaderCircle size={34} />}
          <h1>Open your guest order</h1>
          <p>{message}</p>
          {failed && <Link href="/" className="button button-primary">Return to marketplace</Link>}
        </section>
      </div>
    </main>
  );
}

export default function GuestOrderAccessPage() {
  return <Suspense fallback={<main className="app-page"><div className="app-shell"><div className="loading-card">Opening your secure order link…</div></div></main>}><GuestOrderAccessContent /></Suspense>;
}
