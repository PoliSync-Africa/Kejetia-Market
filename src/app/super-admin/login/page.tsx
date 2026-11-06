"use client";

import { FormEvent, useState } from "react";
import { useRouter } from "next/navigation";
import { ShieldCheck, Eye, EyeOff, LockKeyhole } from "lucide-react";

export default function SuperAdminLoginPage() {
  const router = useRouter();
  const [identifier, setIdentifier] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setBusy(true);
    setMessage("");
    try {
      const response = await fetch("/api/auth/signin", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        cache: "no-store",
        body: JSON.stringify({ identifier, password, requiredRole: "super_admin" })
      });
      const data = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(data.error || "Sign-in failed.");
      router.replace("/super-admin");
      router.refresh();
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "Unable to sign in. Please try again.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <main className="app-page" style={{ minHeight: "calc(100vh - 120px)", display: "grid", placeItems: "center", padding: "32px 16px" }}>
      <section aria-labelledby="super-admin-login-title" style={{ width: "100%", maxWidth: 440, background: "white", border: "1px solid #e9e4da", borderRadius: 18, padding: 28, boxShadow: "0 16px 45px rgba(35,43,34,.08)" }}>
        <div style={{ width: 48, height: 48, borderRadius: 14, background: "#285944", color: "#fff", display: "grid", placeItems: "center", marginBottom: 20 }}><ShieldCheck size={25} /></div>
        <span className="section-kicker">KEJETIA MARKET / SECURE ACCESS</span>
        <h1 id="super-admin-login-title" style={{ fontSize: 28, margin: "10px 0" }}>Super Admin sign in</h1>
        <p style={{ color: "#70766f", lineHeight: 1.65, marginBottom: 24 }}>Sign in with your existing authorized platform account. Super Admin accounts cannot be created from this page.</p>
        <form onSubmit={submit} style={{ display: "grid", gap: 16 }}>
          <label style={{ display: "grid", gap: 7, fontWeight: 600 }}>Email or phone
            <input autoComplete="username" required value={identifier} onChange={event => setIdentifier(event.target.value)} placeholder="Enter your email or phone" style={{ width: "100%", minHeight: 46, padding: "10px 12px", border: "1px solid #d9ded6", borderRadius: 9, background: "#fff" }} />
          </label>
          <label style={{ display: "grid", gap: 7, fontWeight: 600 }}>Password
            <span style={{ display: "flex", alignItems: "center", gap: 8, border: "1px solid #d9ded6", borderRadius: 9, paddingRight: 10 }}>
              <input autoComplete="current-password" required type={showPassword ? "text" : "password"} value={password} onChange={event => setPassword(event.target.value)} style={{ flex: 1, minWidth: 0, minHeight: 44, padding: "10px 12px", border: 0, outline: 0, background: "transparent" }} />
              <button type="button" aria-label={showPassword ? "Hide password" : "Show password"} onClick={() => setShowPassword(value => !value)} style={{ border: 0, background: "transparent", cursor: "pointer", display: "grid", placeItems: "center" }}>{showPassword ? <EyeOff size={18} /> : <Eye size={18} />}</button>
            </span>
          </label>
          {message && <p role="alert" style={{ color: "#a52b2b", background: "#fff3f1", borderRadius: 8, padding: 12, margin: 0 }}>{message}</p>}
          <button type="submit" disabled={busy} style={{ minHeight: 47, border: 0, borderRadius: 9, background: "#285944", color: "#fff", fontWeight: 700, display: "flex", justifyContent: "center", alignItems: "center", gap: 9, cursor: busy ? "wait" : "pointer", opacity: busy ? .7 : 1 }}>
            <LockKeyhole size={17} /> {busy ? "Verifying access…" : "Secure sign in"}
          </button>
        </form>
        <p style={{ color: "#70766f", fontSize: 12, lineHeight: 1.6, margin: "18px 0 0" }}>Access is verified against your account role. Unauthorized accounts are signed out automatically.</p>
      </section>
    </main>
  );
}
