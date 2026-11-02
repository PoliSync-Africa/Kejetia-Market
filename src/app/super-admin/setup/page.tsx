"use client";

import { FormEvent, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { LockKeyhole, ShieldCheck } from "lucide-react";

export default function SuperAdminSetupPage() {
  const router = useRouter();
  const [configured, setConfigured] = useState<boolean | null>(null);
  const [firstName, setFirstName] = useState("");
  const [surname, setSurname] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [bootstrapSecret, setBootstrapSecret] = useState("");
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    fetch("/api/super-admin/bootstrap", { cache: "no-store" })
      .then(response => response.json())
      .then(data => setConfigured(Boolean(data.configured)))
      .catch(() => setConfigured(false));
  }, []);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setBusy(true);
    setMessage("");
    try {
      const response = await fetch("/api/super-admin/bootstrap", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "x-super-admin-bootstrap-key": bootstrapSecret
        },
        cache: "no-store",
        body: JSON.stringify({ firstName, surname, email, password })
      });
      const data = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(data.error || "Secure setup failed.");
      setBootstrapSecret("");
      setPassword("");
      router.replace("/super-admin/mfa/setup");
      router.refresh();
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "Unable to complete secure setup.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <main className="app-page" style={{ minHeight: "calc(100vh - 120px)", display: "grid", placeItems: "center", padding: "32px 16px" }}>
      <section style={{ width: "100%", maxWidth: 480, background: "#fff", border: "1px solid #e9e4da", borderRadius: 18, padding: 28, boxShadow: "0 16px 45px rgba(35,43,34,.08)" }}>
        <div style={{ width: 48, height: 48, borderRadius: 14, background: "#285944", color: "#fff", display: "grid", placeItems: "center", marginBottom: 20 }}><ShieldCheck size={25} /></div>
        <span className="section-kicker">KEJETIA MARKET / ONE-TIME PROVISIONING</span>
        <h1 style={{ fontSize: 27, margin: "10px 0" }}>Create the separate Super Admin identity</h1>
        <p style={{ color: "#70766f", lineHeight: 1.65 }}>This identity is stored separately from buyer, seller and staff accounts. It cannot be created through public registration.</p>
        {configured === true ? (
          <p role="status" style={{ background: "#f3f8f2", borderRadius: 9, padding: 13 }}>A Super Admin account has already been provisioned. This setup page is closed.</p>
        ) : (
          <form onSubmit={submit} style={{ display: "grid", gap: 13 }}>
            <label style={{ display: "grid", gap: 6, fontWeight: 600 }}>First name
              <input required maxLength={60} value={firstName} onChange={e => setFirstName(e.target.value)} autoComplete="given-name" />
            </label>
            <label style={{ display: "grid", gap: 6, fontWeight: 600 }}>Surname
              <input required maxLength={60} value={surname} onChange={e => setSurname(e.target.value)} autoComplete="family-name" />
            </label>
            <label style={{ display: "grid", gap: 6, fontWeight: 600 }}>Email
              <input required type="email" value={email} onChange={e => setEmail(e.target.value)} autoComplete="email" />
            </label>
            <label style={{ display: "grid", gap: 6, fontWeight: 600 }}>New Super Admin password
              <input required minLength={14} maxLength={128} type="password" value={password} onChange={e => setPassword(e.target.value)} autoComplete="new-password" />
            </label>
            <label style={{ display: "grid", gap: 6, fontWeight: 600 }}>One-time server setup key
              <input required type="password" value={bootstrapSecret} onChange={e => setBootstrapSecret(e.target.value)} autoComplete="off" />
            </label>
            {message && <p role="alert" style={{ color: "#a52b2b", background: "#fff3f1", borderRadius: 8, padding: 12, margin: 0 }}>{message}</p>}
            <button type="submit" disabled={busy || configured === null} style={{ minHeight: 47, border: 0, borderRadius: 9, background: "#285944", color: "#fff", fontWeight: 700, cursor: busy ? "wait" : "pointer", opacity: busy || configured === null ? .7 : 1 }}>
              <LockKeyhole size={16} style={{ verticalAlign: "middle", marginRight: 8 }} />{busy ? "Creating secure identity…" : "Create Super Admin"}
            </button>
          </form>
        )}
        {configured === null && <p style={{ color: "#70766f", fontSize: 12 }}>Checking whether setup has already been completed…</p>}
        <p style={{ color: "#70766f", fontSize: 12, lineHeight: 1.6, marginTop: 18 }}>After successful setup, remove the one-time server key from the Render environment. The account remains available for normal Super Admin sign-in.</p>
      </section>
    </main>
  );
}
