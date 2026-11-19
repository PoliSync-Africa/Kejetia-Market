"use client";

import Link from "next/link";
import { FormEvent, useState } from "react";

export default function ForgotPasswordPage() {
  const [email, setEmail] = useState("");
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault(); setBusy(true); setMessage("");
    try {
      const response = await fetch("/api/auth/forgot-password", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ email }), cache: "no-store" });
      const data = await response.json().catch(() => ({}));
      setMessage(data.message || data.error || "Unable to request password recovery.");
    } catch { setMessage("We could not reach the account service. Try again."); }
    finally { setBusy(false); }
  }

  return <main className="app-page account-auth-wallpaper"><div className="app-shell"><section className="account-card" style={{ maxWidth: 560, margin: "48px auto" }}>
    <div className="kejetia-auth-brand" style={{ display: "flex", justifyContent: "center", margin: "0 auto 18px" }}>
  <img src="/favicon-32x32.png" width="28" height="28" alt="Kejetia Online Mall" style={{ display: "block", width: 28, height: 28, objectFit: "contain" }} />
</div>
    <h1>Forgot your password?</h1>
    <p className="muted">Enter the email address associated with your Kejetia Online Mall account. If an account matches, we&apos;ll send a secure recovery code.</p>
    <form className="form-stack" onSubmit={submit}>
      <label>Email address<input type="email" autoComplete="email" value={email} onChange={event => setEmail(event.target.value)} required /></label>
      <button className="button button-primary full" disabled={busy}>{busy ? "Sending…" : "Send recovery code"}</button>
      {message && <p className="form-message" role="status">{message}</p>}
    </form>
    <p className="muted"><Link href="/account">Return to sign in</Link></p>
  </section></div></main>;
}
