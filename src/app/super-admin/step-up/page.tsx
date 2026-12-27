"use client";

import { FormEvent, useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { ArrowLeft, LockKeyhole, ShieldCheck } from "lucide-react";
import { isAllowedSuperAdminStepUpReturnPath } from "@/lib/super-admin-step-up-return";

export default function SuperAdminStepUpPage() {
  const router = useRouter();
  const [password, setPassword] = useState("");
  const [code, setCode] = useState("");
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setBusy(true);
    setMessage("");
    try {
      const response = await fetch("/api/super-admin/auth/step-up", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        cache: "no-store",
        body: JSON.stringify({ password, code })
      });
      const data = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(data.error || "Verification failed.");
      setPassword("");
      setCode("");
      setMessage("Verified. Sensitive controls are unlocked for 10 minutes.");
      const requestedPath = new URLSearchParams(window.location.search).get("next");
      const safePath = requestedPath && requestedPath.startsWith("/") &&
        !requestedPath.startsWith("//") && !requestedPath.startsWith("/\\") &&
        isAllowedSuperAdminStepUpReturnPath(requestedPath)
        ? requestedPath
        : "/super-admin";
      router.replace(safePath);
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "Unable to verify. Please try again.");
    } finally {
      setBusy(false);
    }
  }

  return <main className="app-page kj-auth-screen" style={{ minHeight: "calc(100vh - 120px)", display: "grid", placeItems: "center", padding: "32px 16px" }}>
    <section aria-labelledby="step-up-title" style={{ width: "100%", maxWidth: 480, background: "white", border: "1px solid #e9e4da", borderRadius: 18, padding: 28, boxShadow: "0 16px 45px rgba(35,43,34,.08)" }}>
      <Link href="/super-admin" className="back-link"><ArrowLeft size={16} /> Platform control</Link>
      <div style={{ width: 48, height: 48, borderRadius: 14, background: "#285944", color: "#fff", display: "grid", placeItems: "center", margin: "20px 0" }}><LockKeyhole size={24} /></div>
      <span className="section-kicker">PRIVILEGED ACTION VERIFICATION</span>
      <h1 id="step-up-title" style={{ fontSize: 28, margin: "10px 0" }}>Verify it’s you</h1>
      <p style={{ color: "#70766f", lineHeight: 1.65 }}>Sensitive actions such as seller approval, advertising price changes, identity-document access, dispute decisions and financial reconciliation require a recent password and MFA check. This verification lasts 10 minutes.</p>
      <form onSubmit={submit} style={{ display: "grid", gap: 16, marginTop: 20 }}>
        <label style={{ display: "grid", gap: 7, fontWeight: 600 }}>Current password
          <input type="password" required autoComplete="current-password" value={password} onChange={event => setPassword(event.target.value)} maxLength={128} style={{ width: "100%", minHeight: 46, padding: "10px 12px", border: "1px solid #d9ded6", borderRadius: 9, background: "#fff" }} />
        </label>
        <label style={{ display: "grid", gap: 7, fontWeight: 600 }}>Fresh authenticator or unused recovery code
          <input required autoComplete="one-time-code" value={code} onChange={event => setCode(event.target.value)} maxLength={32} style={{ width: "100%", minHeight: 46, padding: "10px 12px", border: "1px solid #d9ded6", borderRadius: 9, background: "#fff", letterSpacing: ".12em" }} />
          <span style={{ color: "#70766f", fontSize: 12, fontWeight: 400 }}>An authenticator code used during sign-in cannot be reused. Wait for the next code if necessary.</span>
        </label>
        {message && <p role="status" style={{ color: message.startsWith("Verified") ? "#285944" : "#a52b2b", lineHeight: 1.5 }}>{message}</p>}
        <button className="button button-primary" type="submit" disabled={busy} style={{ minHeight: 46 }}><ShieldCheck size={17} /> {busy ? "Verifying…" : "Verify and unlock controls"}</button>
      </form>
    </section>
  </main>;
}
