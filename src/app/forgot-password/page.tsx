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
    <div className="kejetia-auth-brand" style={{ display: "flex", alignItems: "center", justifyContent: "center", gap: 10, margin: "0 auto 22px", width: "fit-content", maxWidth: "100%" }}>
  <span aria-hidden="true" style={{ display: "grid", placeItems: "center", width: 42, height: 42, flex: "0 0 42px", border: "1px solid #F07816", borderRadius: 12, background: "#fff", boxShadow: "0 3px 10px rgba(240,120,22,.12)" }}>
    <img src="/favicon-32x32.png" width="30" height="30" alt="" aria-hidden="true" style={{ display: "block", width: 30, height: 30, objectFit: "contain" }} />
  </span>
  <span style={{ color: "#252525", fontSize: 14, fontWeight: 800, lineHeight: 1.2, letterSpacing: ".01em" }}>KEJETIA <span style={{ color: "#D95F00" }}>ONLINE MALL</span></span>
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
