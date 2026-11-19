"use client";

import { FormEvent, useState } from "react";
import { useRouter } from "next/navigation";
import { ShieldCheck, Eye, EyeOff, LockKeyhole } from "lucide-react";

export default function SuperAdminLoginPage() {
  const router = useRouter();
  const [identifier, setIdentifier] = useState("");
  const [password, setPassword] = useState("");
  const [mfaCode, setMfaCode] = useState("");
  const [mfaRequired, setMfaRequired] = useState(false);
  const [showPassword, setShowPassword] = useState(false);
  const [message, setMessage] = useState("");
  const [messageIsInfo, setMessageIsInfo] = useState(false);
  const [busy, setBusy] = useState(false);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setBusy(true);
    setMessage("");
    setMessageIsInfo(false);
    try {
      const response = await fetch("/api/super-admin/auth/signin", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        cache: "no-store",
        body: JSON.stringify({ email: identifier, password, ...(mfaRequired ? { mfaCode } : {}) })
      });
      const data = await response.json().catch(() => ({}));
      if (data.mfaSetupRequired) {
        router.replace("/super-admin/mfa/setup");
        router.refresh();
        return;
      }
      if (data.mfaRequired) {
        setMfaRequired(true);
        setMessageIsInfo(true);
        setMessage("Enter the 6-digit code from your authenticator app, or use one unused recovery code.");
        return;
      }
      if (!response.ok) throw new Error(data.error || "Sign-in failed.");
      router.replace("/super-admin");
      router.refresh();
    } catch (error) {
      setMessageIsInfo(false);
      setMessage(error instanceof Error ? error.message : "Unable to sign in. Please try again.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <main className="app-page" style={{ minHeight: "calc(100vh - 120px)", display: "grid", placeItems: "center", padding: "32px 16px" }}>
      <section aria-labelledby="super-admin-login-title" style={{ width: "100%", maxWidth: 440, background: "white", border: "1px solid #e9e4da", borderRadius: 18, padding: 28, boxShadow: "0 16px 45px rgba(35,43,34,.08)" }}>
        <div className="kejetia-auth-brand" style={{ display: "flex", alignItems: "center", justifyContent: "center", gap: 10, margin: "0 auto 22px", width: "fit-content", maxWidth: "100%" }}>
  <span aria-hidden="true" style={{ display: "grid", placeItems: "center", width: 42, height: 42, flex: "0 0 42px", border: "1px solid #F07816", borderRadius: 12, background: "#fff", boxShadow: "0 3px 10px rgba(240,120,22,.12)" }}>
    <img src="/favicon-32x32.png" width="30" height="30" alt="" aria-hidden="true" style={{ display: "block", width: 30, height: 30, objectFit: "contain" }} />
  </span>
  <span style={{ color: "#252525", fontSize: 14, fontWeight: 800, lineHeight: 1.2, letterSpacing: ".01em" }}>KEJETIA <span style={{ color: "#D95F00" }}>ONLINE MALL</span></span>
</div>
        <span className="section-kicker">KEJETIA MARKET / SECURE ACCESS</span>
        <h1 id="super-admin-login-title" style={{ fontSize: 28, margin: "10px 0" }}>Super Admin sign in</h1>
        <p style={{ color: "#70766f", lineHeight: 1.65, marginBottom: 24 }}>Sign in with the separately provisioned Super Admin identity. Buyer, seller and staff accounts cannot access this area.</p>
        <form onSubmit={submit} style={{ display: "grid", gap: 16 }}>
          <label style={{ display: "grid", gap: 7, fontWeight: 600 }}>Super Admin email
            <input id="super-admin-email" name="email" autoComplete="username" required value={identifier} onChange={event => setIdentifier(event.target.value)} placeholder="Enter your Super Admin email" style={{ width: "100%", minHeight: 46, padding: "10px 12px", border: "1px solid #d9ded6", borderRadius: 9, background: "#fff" }} />
          </label>
          <label style={{ display: "grid", gap: 7, fontWeight: 600 }}>Password
            <span style={{ display: "flex", alignItems: "center", gap: 8, border: "1px solid #d9ded6", borderRadius: 9, paddingRight: 10 }}>
              <input id="super-admin-password" name="password" autoComplete="current-password" required type={showPassword ? "text" : "password"} value={password} onChange={event => setPassword(event.target.value)} style={{ flex: 1, minWidth: 0, minHeight: 44, padding: "10px 12px", border: 0, outline: 0, background: "transparent" }} />
              <button type="button" aria-label={showPassword ? "Hide password" : "Show password"} onClick={() => setShowPassword(value => !value)} style={{ border: 0, background: "transparent", cursor: "pointer", display: "grid", placeItems: "center" }}>{showPassword ? <EyeOff size={18} /> : <Eye size={18} />}</button>
            </span>
          </label>
          {mfaRequired && (
            <label style={{ display: "grid", gap: 7, fontWeight: 600 }}>Authenticator or recovery code
              <input id="super-admin-mfa-code" name="mfaCode" required autoComplete="one-time-code" inputMode="text" maxLength={32} value={mfaCode} onChange={event => setMfaCode(event.target.value)} placeholder="6-digit code or recovery code" style={{ width: "100%", minHeight: 46, padding: "10px 12px", border: "1px solid #d9ded6", borderRadius: 9, background: "#fff", letterSpacing: ".12em" }} />
              <span style={{ color: "#70766f", fontSize: 12, fontWeight: 400 }}>Recovery codes are single-use. Store unused codes somewhere secure.</span>
            </label>
          )}
          {message && <p role="status" style={{ color: messageIsInfo ? "#285944" : "#a52b2b", background: messageIsInfo ? "#f3f8f2" : "#fff3f1", borderRadius: 8, padding: 12, margin: 0 }}>{message}</p>}
          <button type="submit" disabled={busy} style={{ minHeight: 47, border: 0, borderRadius: 9, background: "#285944", color: "#fff", fontWeight: 700, display: "flex", justifyContent: "center", alignItems: "center", gap: 9, cursor: busy ? "wait" : "pointer", opacity: busy ? .7 : 1 }}>
            <LockKeyhole size={17} /> {busy ? "Verifying access…" : mfaRequired ? "Verify and sign in" : "Secure sign in"}
          </button>
        </form>
        <p style={{ color: "#70766f", fontSize: 12, lineHeight: 1.6, margin: "18px 0 0" }}>Access is verified against the separate Super Admin account and session store.</p>
      </section>
    </main>
  );
}
