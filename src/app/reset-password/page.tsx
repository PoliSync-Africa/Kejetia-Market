"use client";

import Link from "next/link";
import { FormEvent, useState } from "react";
import { Eye, EyeOff } from "lucide-react";

export default function ResetPasswordPage() {
  const [email, setEmail] = useState("");
  const [code, setCode] = useState("");
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [message, setMessage] = useState("");
  const [done, setDone] = useState(false);
  const [busy, setBusy] = useState(false);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault(); setMessage("");
    if (password !== confirmPassword) { setMessage("Passwords do not match."); return; }
    setBusy(true);
    try {
      const response = await fetch("/api/auth/reset-password", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ email, code, password }), cache: "no-store" });
      const data = await response.json().catch(() => ({}));
      if (!response.ok) { setMessage(data.error || "Unable to reset your password."); return; }
      setDone(true); setMessage(data.message || "Password reset successfully.");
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
    <h1>Set a new password</h1>
    <p className="muted">Enter the email address and six-digit recovery code we sent you, then choose a new password.</p>
    <form className="form-stack" onSubmit={submit}>
      <label>Email address<input type="email" autoComplete="email" value={email} onChange={event => setEmail(event.target.value)} required /></label>
      <label>Recovery code<input inputMode="numeric" autoComplete="one-time-code" pattern="[0-9]{6}" minLength={6} maxLength={6} value={code} onChange={event => setCode(event.target.value.replace(/\D/g, "").slice(0, 6))} required /></label>
      <label>New password<div style={{ display: "flex", gap: 8 }}><input style={{ flex: 1, minWidth: 0 }} type={showPassword ? "text" : "password"} autoComplete="new-password" minLength={8} maxLength={128} value={password} onChange={event => setPassword(event.target.value)} required /><button className="button button-soft" type="button" aria-label={showPassword ? "Hide passwords" : "Show passwords"} onClick={() => setShowPassword(value => !value)}>{showPassword ? <EyeOff size={18} /> : <Eye size={18} />}</button></div></label>
      <label>Confirm new password<input type={showPassword ? "text" : "password"} autoComplete="new-password" minLength={8} maxLength={128} value={confirmPassword} onChange={event => setConfirmPassword(event.target.value)} required /></label>
      <button className="button button-primary full" disabled={busy || done}>{busy ? "Updating…" : done ? "Password updated" : "Reset password"}</button>
      {message && <p className="form-message" role="status">{message}</p>}
    </form>
    {done && <p><Link href="/account">Go to sign in</Link></p>}
    {!done && <p className="muted"><Link href="/forgot-password">Request another recovery code</Link></p>}
  </section></div></main>;
}
