"use client";

import { useState, type FormEvent } from "react";
import Link from "next/link";
import { ArrowLeft, Fingerprint, ShieldCheck } from "lucide-react";

export default function AccountMfaChallengePage() {
  const [code, setCode] = useState("");
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const [recoveryMode, setRecoveryMode] = useState(false);

  async function verify(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const trimmed = code.trim();
    if (recoveryMode ? !/^[A-Fa-f0-9\s-]{24,40}$/.test(trimmed) : !/^\d{6}$/.test(trimmed)) {
      setMessage(recoveryMode ? "Enter one unused 24-character recovery code." : "Enter the six-digit code from your authenticator app.");
      return;
    }
    setBusy(true);
    setMessage("");
    try {
      const response = await fetch("/api/account/mfa/verify", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "same-origin",
        cache: "no-store",
        body: JSON.stringify({ code: trimmed })
      });
      const data = await response.json().catch(() => ({}));
      if (!response.ok || data.ok !== true) throw new Error(data.error || "Authenticator verification failed.");
      const requestedReturnTo = new URLSearchParams(window.location.search).get("returnTo");
      const safeReturnTo = ["/cart", "/?saved=1", "/?notifications=1"].includes(requestedReturnTo || "") ? requestedReturnTo : null;
      window.location.assign(safeReturnTo || "/account?mfa=verified");
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "Authenticator verification failed.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <main className="settings-page">
      <Link href="/account" className="back-link"><ArrowLeft size={16} /> Back to sign in</Link>
      <header className="settings-heading">
        <div className="kejetia-auth-brand" style={{ display: "flex", alignItems: "center", justifyContent: "center", gap: 10, margin: "0 auto 22px", width: "fit-content", maxWidth: "100%" }}>
  <span aria-hidden="true" style={{ display: "grid", placeItems: "center", width: 42, height: 42, flex: "0 0 42px", border: "1px solid #F07816", borderRadius: 12, background: "#fff", boxShadow: "0 3px 10px rgba(240,120,22,.12)" }}>
    <img src="/favicon-32x32.png" width="30" height="30" alt="" aria-hidden="true" style={{ display: "block", width: 30, height: 30, objectFit: "contain" }} />
  </span>
  <span style={{ color: "#252525", fontSize: 14, fontWeight: 800, lineHeight: 1.2, letterSpacing: ".01em" }}>KEJETIA <span style={{ color: "#D95F00" }}>ONLINE MALL</span></span>
</div>
        <span className="section-kicker">SECOND-FACTOR VERIFICATION</span>
        <h1>Verify your authenticator</h1>
        <p>Your password or Google identity was accepted. Complete the second step to finish signing in.</p>
      </header>
      <section className="settings-card">
        <h2><Fingerprint size={18} /> {recoveryMode ? "Use a recovery code" : "Authenticator code"}</h2>
        <form className="form-stack" onSubmit={verify}>
          <label>{recoveryMode ? "Unused recovery code" : "Six-digit authenticator code"}
            <input
              value={code}
              onChange={event => setCode(recoveryMode ? event.target.value.slice(0, 40) : event.target.value.replace(/\D/g, "").slice(0, 6))}
              autoComplete={recoveryMode ? "off" : "one-time-code"}
              inputMode={recoveryMode ? "text" : "numeric"}
              maxLength={recoveryMode ? 40 : 6}
              required
              disabled={busy}
            />
          </label>
          <button type="submit" className="button button-primary" disabled={busy || !code.trim()}>
            {busy ? "Verifying…" : "Verify and sign in"}
          </button>
        </form>
        <button type="button" className="button button-soft" style={{ marginTop: 12 }} onClick={() => { setRecoveryMode(value => !value); setCode(""); setMessage(""); }} disabled={busy}>
          {recoveryMode ? "Use authenticator app instead" : "I cannot access my authenticator"}
        </button>
        {message && <p role="status" className="settings-status">{message}</p>}
      </section>
      <section className="settings-card">
        <h2><ShieldCheck size={18} /> Keep your account secure</h2>
        <p>Each authenticator code can be used once. Recovery codes are single-use; if you use one, make sure you keep your remaining codes safe.</p>
        <p>If you did not start this sign-in, close this page and do not share any verification code.</p>
      </section>
    </main>
  );
}
