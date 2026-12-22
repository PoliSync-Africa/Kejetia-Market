"use client";

import Link from "next/link";
import { Suspense, useEffect, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import "../../jobs.css";

type VerificationState = "verifying" | "success" | "failed";

function JobsPaymentCallbackContent() {
  const params = useSearchParams();
  const router = useRouter();
  const reference = params.get("reference") || "";
  const [state, setState] = useState<VerificationState>("verifying");
  const [message, setMessage] = useState("Confirming your payment with Paystack. Please keep this page open.");
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    let active = true;
    if (!reference) {
      setState("failed");
      setMessage("The payment reference is missing. Nothing has been activated.");
      return () => { active = false; };
    }
    (async () => {
      try {
        const response = await fetch("/api/jobs/payments/verify", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          credentials: "same-origin",
          cache: "no-store",
          body: JSON.stringify({ reference })
        });
        const data = await response.json().catch(() => ({}));
        if (!active) return;
        if (response.ok && data.verified === true) {
          setState("success");
          const baseMessage = data.type === "seeker_profile"
            ? "Your job-seeker profile is now active for 60 days."
            : "Your paid vacancy listing has been published for 60 days.";
          setMessage(data.autoRenewRequested === true && data.autoRenewEnabled !== true
            ? baseMessage + " Paystack did not provide a reusable authorisation, so automatic renewal is unavailable for this payment; renew manually before expiry."
            : data.autoRenewEnabled === true ? baseMessage + " Automatic renewal is enabled." : baseMessage);
        } else {
          setState("failed");
          setMessage(data.error || "Payment is not confirmed yet. Your drafts remain saved and private. You can safely retry verification.");
        }
      } catch {
        if (!active) return;
        setState("failed");
        setMessage("We could not reach the verification service. Your drafts remain saved; retry verification before making another payment.");
      }
    })();
    return () => { active = false; };
  }, [reference, attempt]);

  async function retry() {
    setState("verifying");
    setMessage("Checking the payment reference again…");
    setAttempt(value => value + 1);
  }

  return <main className="jobs-page"><div className="jobs-shell jobs-payment-result">
    <span className="jobs-eyebrow">JOBS & CAREERS · PAYMENT</span>
    <h1>{state === "success" ? "Payment verified" : state === "verifying" ? "Verifying payment" : "Payment not confirmed"}</h1>
    <p role={state === "failed" ? "alert" : "status"}>{message}</p>
    {reference && <p className="jobs-small-note">Reference: <code>{reference}</code></p>}
    {state === "failed" && <button className="jobs-button jobs-button-primary" type="button" onClick={retry}>Retry verification</button>}
    {state === "success" && <button className="jobs-button jobs-button-primary" type="button" onClick={() => router.replace("/jobs")}>Continue to Jobs & Careers</button>}
    <p><Link href="/jobs">Return to Jobs & Careers</Link></p>
  </div></main>;
}

export default function JobsPaymentCallbackPage() { return <Suspense fallback={<main className="jobs-page"><div className="jobs-shell">Verifying payment…</div></main>}><JobsPaymentCallbackContent /></Suspense>; }
