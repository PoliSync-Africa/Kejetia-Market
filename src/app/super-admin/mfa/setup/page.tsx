"use client";

import { FormEvent, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { Copy, KeyRound, ShieldCheck } from "lucide-react";

type SetupData = { secret: string; otpauthUri: string };

export default function SuperAdminMfaSetupPage() {
  const router = useRouter();
  const [setup, setSetup] = useState<SetupData | null>(null);
  const [code, setCode] = useState("");
  const [recoveryCodes, setRecoveryCodes] = useState<string[]>([]);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    let active = true;
    fetch("/api/super-admin/auth/mfa/setup", { cache: "no-store" })
      .then(async response => {
        const data = await response.json().catch(() => ({}));
        if (!response.ok) throw new Error(data.error || "Your MFA setup session is unavailable.");
        if (active) setSetup(data as SetupData);
      })
      .catch(reason => {
        if (active) setError(reason instanceof Error ? reason.message : "Unable to load MFA setup.");
      });
    return () => { active = false; };
  }, []);

  async function copyText(value: string, successMessage: string) {
    try {
      await navigator.clipboard.writeText(value);
      setCopied(true);
      setMessage(successMessage);
    } catch {
      setError("Clipboard access was blocked. Select and copy the text manually.");
    }
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setBusy(true);
    setError("");
    setMessage("");
    try {
      const response = await fetch("/api/super-admin/auth/mfa/setup", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        cache: "no-store",
        body: JSON.stringify({ code })
      });
      const data = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(data.error || "Unable to verify the authenticator code.");
      setRecoveryCodes(Array.isArray(data.recoveryCodes) ? data.recoveryCodes : []);
      setSetup(null);
      setCode("");
      setMessage("Authenticator verification succeeded. Save all recovery codes before continuing.");
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "Unable to complete MFA setup.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <main className="app-page kj-auth-screen" style={{ minHeight: "calc(100vh - 120px)", display: "grid", placeItems: "center", padding: "32px 16px" }}>
      <section style={{ width: "100%", maxWidth: 560, background: "#fff", border: "1px solid #e9e4da", borderRadius: 18, padding: 28, boxShadow: "0 16px 45px rgba(35,43,34,.08)" }}>
        <div style={{ width: 48, height: 48, borderRadius: 14, background: "#285944", color: "#fff", display: "grid", placeItems: "center", marginBottom: 20 }}><ShieldCheck size={25} /></div>
        <span className="section-kicker">KEJETIA MARKET / MULTI-FACTOR SECURITY</span>
        <h1 style={{ fontSize: 27, margin: "10px 0" }}>Secure your Super Admin account</h1>

        {recoveryCodes.length > 0 ? (
          <>
            <p style={{ color: "#285944", lineHeight: 1.65 }}>Your authenticator is enabled. Each recovery code can be used once if you lose access to your authenticator.</p>
            <div style={{ background: "#fff8e8", border: "1px solid #ead9ad", borderRadius: 10, padding: 14, margin: "16px 0" }}>
              <strong>Save these recovery codes now.</strong>
              <p style={{ margin: "6px 0 0", fontSize: 13, lineHeight: 1.5 }}>They are shown only once and cannot be retrieved later. Store them in a secure password manager or other protected location. Do not share them.</p>
            </div>
            <div aria-label="One-time recovery codes" style={{ display: "grid", gridTemplateColumns: "repeat(2, minmax(0, 1fr))", gap: 8, margin: "16px 0" }}>
              {recoveryCodes.map(value => <code key={value} style={{ padding: 10, background: "#f5f6f3", borderRadius: 7, fontSize: 13, textAlign: "center", overflowWrap: "anywhere" }}>{value}</code>)}
            </div>
            <button type="button" onClick={() => copyText(recoveryCodes.join("\n"), "Recovery codes copied. Store them securely.")} style={{ minHeight: 44, border: "1px solid #285944", borderRadius: 9, background: "#fff", color: "#285944", fontWeight: 700, width: "100%", display: "flex", justifyContent: "center", alignItems: "center", gap: 8 }}>
              <Copy size={16} /> Copy recovery codes
            </button>
            <button type="button" onClick={() => router.replace("/super-admin")} style={{ minHeight: 47, border: 0, borderRadius: 9, background: "#285944", color: "#fff", fontWeight: 700, width: "100%", marginTop: 12 }}>
              I have saved my codes — continue
            </button>
          </>
        ) : setup ? (
          <>
            <p style={{ color: "#70766f", lineHeight: 1.65 }}>Add Kejetia Online Mall to an authenticator app such as Google Authenticator, Microsoft Authenticator, 1Password or another TOTP-compatible app. Choose manual setup and enter this key.</p>
            <div style={{ background: "#f5f6f3", border: "1px solid #e0e5dc", borderRadius: 10, padding: 16, margin: "16px 0" }}>
              <span style={{ display: "block", color: "#70766f", fontSize: 12, marginBottom: 8 }}>Authenticator setup key</span>
              <code style={{ display: "block", fontSize: 18, fontWeight: 700, letterSpacing: ".12em", overflowWrap: "anywhere" }}>{setup.secret}</code>
              <button type="button" onClick={() => copyText(setup.secret, "Authenticator key copied. Add it to your authenticator app.")} style={{ marginTop: 12, border: 0, background: "transparent", color: "#285944", fontWeight: 700, display: "inline-flex", alignItems: "center", gap: 7 }}>
                <Copy size={15} /> Copy setup key
              </button>
            </div>
            <p style={{ color: "#70766f", fontSize: 13, lineHeight: 1.5 }}>Use a time-based one-time password (TOTP), 6 digits, with a 30-second interval. The key is temporary until you verify your first code.</p>
            <form onSubmit={submit} style={{ display: "grid", gap: 12, marginTop: 20 }}>
              <label style={{ display: "grid", gap: 7, fontWeight: 600 }}>Enter the 6-digit code from your authenticator
                <input required inputMode="numeric" autoComplete="one-time-code" pattern="[0-9]{6}" maxLength={6} value={code} onChange={event => setCode(event.target.value.replace(/\D/g, "").slice(0, 6))} placeholder="000000" style={{ minHeight: 48, padding: "10px 12px", border: "1px solid #d9ded6", borderRadius: 9, letterSpacing: ".3em", fontSize: 18 }} />
              </label>
              <button type="submit" disabled={busy || code.length !== 6} style={{ minHeight: 47, border: 0, borderRadius: 9, background: "#285944", color: "#fff", fontWeight: 700, opacity: busy || code.length !== 6 ? .65 : 1 }}>
                <KeyRound size={16} style={{ verticalAlign: "middle", marginRight: 8 }} />{busy ? "Verifying…" : "Verify and enable MFA"}
              </button>
            </form>
          </>
        ) : (
          <p style={{ color: "#70766f", lineHeight: 1.65 }}>{error || "Loading your secure MFA setup…"}</p>
        )}

        {message && <p role="status" style={{ color: "#285944", background: "#f3f8f2", borderRadius: 8, padding: 12, margin: "14px 0 0" }}>{message}</p>}
        {error && setup && <p role="alert" style={{ color: "#a52b2b", background: "#fff3f1", borderRadius: 8, padding: 12, margin: "14px 0 0" }}>{error}</p>}
        {copied && <span aria-live="polite" style={{ position: "absolute", width: 1, height: 1, overflow: "hidden" }}>Copied</span>}
        <p style={{ color: "#70766f", fontSize: 12, lineHeight: 1.6, margin: "18px 0 0" }}>Enrollment expires after 10 minutes. If it expires, sign in again to start a new enrollment.</p>
      </section>
    </main>
  );
}
