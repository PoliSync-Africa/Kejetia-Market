"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { ArrowLeft, Fingerprint, LockKeyhole, ShieldCheck } from "lucide-react";

type LockConfig = { enabled: boolean; method: "password" | "device"; idleMinutes: number; credentialId?: string };
const STORAGE_KEY = "kejetia.app-lock.v1";
function readConfig(): LockConfig { try { const raw = localStorage.getItem(STORAGE_KEY); if (raw) { const parsed = JSON.parse(raw); if (parsed?.enabled && (parsed.method === "password" || parsed.method === "device")) return { enabled: true, method: parsed.method, idleMinutes: [1,5,15,30].includes(parsed.idleMinutes) ? parsed.idleMinutes : 5, credentialId: typeof parsed.credentialId === "string" ? parsed.credentialId : undefined }; } } catch {} return { enabled: false, method: "password", idleMinutes: 5 }; }
function randomBytes(length: number) { const bytes = new Uint8Array(length); crypto.getRandomValues(bytes); return bytes; }
function toBase64Url(bytes: ArrayBuffer) { return btoa(String.fromCharCode(...new Uint8Array(bytes))).replace(/\+/g,"-").replace(/\//g,"_").replace(/=+$/,""); }

export default function AppLockSettingsPage() {
  const [config, setConfig] = useState<LockConfig>({ enabled: false, method: "password", idleMinutes: 5 });
  const [signedIn, setSignedIn] = useState(false);
  const [loading, setLoading] = useState(true);
  const [password, setPassword] = useState("");
  const [method, setMethod] = useState<"password" | "device">("password");
  const [idleMinutes, setIdleMinutes] = useState(5);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  useEffect(() => {
    const loadedConfig = readConfig();
    setConfig(loadedConfig);
    setIdleMinutes(loadedConfig.idleMinutes);
    fetch("/api/auth/me", { cache: "no-store" }).then(async response => { const data = await response.json().catch(() => ({})); setSignedIn(response.ok && data?.authenticated === true); }).catch(() => setSignedIn(false)).finally(() => setLoading(false));
  }, []);
  async function verifyPassword(value: string) {
    const response = await fetch("/api/account/app-lock/verify", { method: "POST", headers: { "Content-Type": "application/json" }, cache: "no-store", body: JSON.stringify({ password: value }) });
    const data = await response.json().catch(() => ({}));
    if (!response.ok) throw new Error(data.error || "Password verification failed.");
  }
  async function enable() {
    setBusy(true); setMessage("");
    try {
      let credentialId: string | undefined;
      if (method === "password") {
        await verifyPassword(password);
      } else {
        if (!window.PublicKeyCredential || !navigator.credentials?.create || !window.isSecureContext) throw new Error("Device authentication is not supported by this browser. Choose password lock instead.");
        const credential = await navigator.credentials.create({ publicKey: {
          challenge: randomBytes(32), rp: { name: "Kejetia Market", id: window.location.hostname },
          user: { id: randomBytes(16), name: "Kejetia Market user", displayName: "Kejetia Market user" },
          pubKeyCredParams: [{ type: "public-key", alg: -7 }, { type: "public-key", alg: -257 }],
          authenticatorSelection: { authenticatorAttachment: "platform", userVerification: "required", residentKey: "preferred" },
          timeout: 60000, attestation: "none"
        } });
        if (!(credential instanceof PublicKeyCredential)) throw new Error("Device authentication setup was cancelled.");
        credentialId = toBase64Url(credential.rawId);
      }
      const next: LockConfig = { enabled: true, method, idleMinutes, credentialId };
      localStorage.setItem(STORAGE_KEY, JSON.stringify(next)); setConfig(next); setPassword("");
      setMessage(method === "device" ? "Device authentication is enabled on this browser." : "Password app lock is enabled.");
    } catch (error) { setMessage(error instanceof Error ? error.message : "App lock could not be enabled."); }
    finally { setBusy(false); }
  }
  function disable() { localStorage.removeItem(STORAGE_KEY); setConfig({ enabled: false, method: "password", idleMinutes: 5 }); setMessage("App lock disabled on this device."); }
  async function saveTimeout() {
    const next = { ...config, idleMinutes }; localStorage.setItem(STORAGE_KEY, JSON.stringify(next)); setConfig(next); setMessage("Auto-lock timeout saved on this device.");
  }
  return <main className="settings-page">
    <Link href="/settings" className="back-link"><ArrowLeft size={16}/> Back to settings</Link>
    <header className="settings-heading"><span className="section-kicker">WORKSPACE SECURITY</span><h1><LockKeyhole size={25} style={{verticalAlign:"-4px"}}/> App lock</h1><p>Require your account password or device authentication when reopening your workspace after inactivity.</p></header>
    <section className="settings-card">
      <h2><ShieldCheck size={18}/> Protect this device</h2>
      <p>App lock is a local privacy barrier for this browser. It does not replace account sign-in, server-side authorization, or signing out of shared devices.</p>
      {config.enabled ? <><div className="setting-row"><span><strong>App lock status</strong><small>{config.method === "device" ? "Device authentication" : "Account password"} · this device only</small></span><strong>Enabled</strong></div>
        <label className="setting-row"><span><strong>Lock after inactivity</strong><small>Also locks when this tab is hidden.</small></span><select value={idleMinutes} onChange={event => setIdleMinutes(Number(event.target.value))}><option value={1}>1 minute</option><option value={5}>5 minutes</option><option value={15}>15 minutes</option><option value={30}>30 minutes</option></select></label>
        <div className="settings-footer"><button type="button" className="button button-primary" onClick={() => void saveTimeout()}>Save timeout</button><button type="button" className="button button-soft" onClick={disable}>Disable app lock</button></div>
      </> : <><p>Choose how to unlock your workspace.</p>
        <label className="setting-row"><input type="radio" name="lock-method" checked={method === "password"} onChange={() => setMethod("password")}/><span style={{flex:1}}><strong>Account password</strong><small>Verify your current Kejetia Market password when enabling and unlocking.</small></span><LockKeyhole size={18}/></label>
        <label className="setting-row"><input type="radio" name="lock-method" checked={method === "device"} onChange={() => setMethod("device")}/><span style={{flex:1}}><strong>Device authentication</strong><small>Use a supported platform authenticator such as fingerprint, Face ID, or device PIN.</small></span><Fingerprint size={18}/></label>
        {method === "password" && <label className="form-stack"><strong>Current account password</strong><input type="password" autoComplete="current-password" value={password} onChange={event => setPassword(event.target.value)} disabled={busy} placeholder="Enter your password"/></label>}
        <button type="button" className="button button-primary" disabled={loading || !signedIn || busy || (method === "password" && !password)} onClick={() => void enable()}>{busy ? "Setting up…" : "Enable app lock"}</button>
      </>}
      {!loading && !signedIn && <p role="status" className="settings-status">Sign in to enable app lock.</p>}
      {message && <p role="status" className="settings-status">{message}</p>}
    </section>
  </main>;
}
