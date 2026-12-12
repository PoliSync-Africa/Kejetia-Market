"use client";

import Link from "next/link";
import { FormEvent, useEffect, useState } from "react";

export default function VerifyEmailPage() {
  const [email, setEmail] = useState("");
  const [returnTo, setReturnTo] = useState("/account");
  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    setEmail(params.get("email") || "");
    // Whitelist known same-origin destinations; do not allow open redirects.
    const requestedReturnTo = params.get("returnTo");
    setReturnTo(
      requestedReturnTo === "/seller"
        ? "/seller"
        : requestedReturnTo === "/seller/register?continue=seller"
          ? "/seller/register?continue=seller"
          : requestedReturnTo === "/cart"
            ? "/?saved=1"
            : requestedReturnTo === "/orders"
              ? "/orders"
              : requestedReturnTo === "/account?section=profile"
                ? "/account?section=profile"
                : String(requestedReturnTo || "").match(/^\/checkout\?orderId=[a-f\d]{24}$/i)
                  ? requestedReturnTo || "/account"
                  : requestedReturnTo === "/?saved=1"
              ? "/?saved=1"
              : requestedReturnTo === "/?notifications=1"
                ? "/?notifications=1"
                : "/account",
    );
  }, []);
  const [code, setCode] = useState("");
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setBusy(true); setMessage("");
    try {
      const response = await fetch("/api/auth/verify-email", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ email, code }), cache: "no-store" });
      const data = await response.json().catch(() => ({}));
      if (!response.ok) { setMessage(data.error || "Unable to verify this email."); return; }
      window.location.assign(returnTo);
    } catch { setMessage("We could not reach the verification service. Try again."); }
    finally { setBusy(false); }
  }

  async function resend() {
    setBusy(true); setMessage("");
    try {
      const response = await fetch("/api/auth/resend-verification", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ email }), cache: "no-store" });
      const data = await response.json().catch(() => ({}));
      setMessage(data.message || data.error || (response.ok ? "If the account needs verification, a new code will be sent." : "Could not request a new code."));
    } catch { setMessage("We could not reach the email service. Try again."); }
    finally { setBusy(false); }
  }

  return <main className="app-page account-auth-wallpaper"><div className="app-shell"><section className="account-card" style={{ maxWidth: 520, margin: "48px auto" }}>
    <h1>Verify your email</h1>
    <p className="muted">Enter the six-digit code sent to your email address. The code expires after 10 minutes.</p>
    <form className="form-stack" onSubmit={submit}>
      <label>Email address<input type="email" autoComplete="email" value={email} onChange={event => setEmail(event.target.value)} required /></label>
      <label>Verification code<input inputMode="numeric" autoComplete="one-time-code" pattern="[0-9]{6}" maxLength={6} value={code} onChange={event => setCode(event.target.value.replace(/\D/g, "").slice(0, 6))} required /></label>
      <button className="button button-primary full" disabled={busy}>{busy ? "Please wait…" : "Verify email"}</button>
      <button type="button" className="button button-soft full" disabled={busy || !email} onClick={resend}>Resend code</button>
      {message && <p className="form-message" role="status">{message}</p>}
    </form>
    <p className="muted"><Link href={returnTo}>Continue</Link> · <Link href="/account">Return to sign in</Link></p>
  </section></div></main>;
}
