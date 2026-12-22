"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { CheckCircle2, CircleAlert, LoaderCircle } from "lucide-react";

export default function JobsPaymentCallbackPage() {
  const [state, setState] = useState<"checking" | "success" | "error">("checking");
  const [message, setMessage] = useState("Checking the payment directly with Paystack…");

  useEffect(() => {
    let active = true;
    const reference = new URLSearchParams(window.location.search).get("reference") || new URLSearchParams(window.location.search).get("trxref") || "";
    if (!reference) {
      setState("error");
      setMessage("No payment reference was returned. Your draft has not been published.");
      return;
    }
    fetch("/api/jobs/payments/verify", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ reference }),
      cache: "no-store"
    }).then(async response => {
      const data = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(data.error || "Payment verification is still pending.");
      if (active) {
        setState("success");
        setMessage(data.type === "seeker_profile" ? "Your job-seeker profile has been activated for 60 days." : "Your selected vacancy draft or drafts have been published for 60 days.");
      }
    }).catch(error => {
      if (active) {
        setState("error");
        setMessage(error instanceof Error ? error.message : "Payment could not be verified. Your draft remains saved; do not pay again.");
      }
    });
    return () => { active = false; };
  }, []);

  return <main className="jobs-payment-page"><section className="jobs-payment-card">
    {state === "checking" ? <LoaderCircle size={34} className="jobs-payment-spinner"/> : state === "success" ? <CheckCircle2 size={38} className="jobs-payment-success"/> : <CircleAlert size={38} className="jobs-payment-error"/>}
    <h1>{state === "checking" ? "Verifying your payment" : state === "success" ? "Payment verified" : "Payment not confirmed"}</h1>
    <p role={state === "error" ? "alert" : "status"}>{message}</p>
    {state === "error" && <p className="jobs-payment-note">A browser redirect is not proof of payment. Kejetia checks the transaction with Paystack before activating or publishing anything. If you were charged, keep your reference and contact support rather than paying twice.</p>}
    <Link href="/jobs" className="jobs-payment-link">{state === "success" ? "Continue to Jobs & Careers" : "Return to Jobs & Careers"}</Link>
  </section></main>;
}
