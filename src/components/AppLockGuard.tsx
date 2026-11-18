"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { LockKeyhole, Fingerprint } from "lucide-react";

type LockConfig = { enabled: boolean; method: "password" | "device"; idleMinutes: number; credentialId?: string };
const STORAGE_KEY = "kejetia.app-lock.v1";
function readConfig(): LockConfig | null { try { const raw = localStorage.getItem(STORAGE_KEY); if (!raw) return null; const value = JSON.parse(raw); return value?.enabled === true && (value.method === "password" || value.method === "device") ? { enabled: true, method: value.method, idleMinutes: [1,5,15,30].includes(value.idleMinutes) ? value.idleMinutes : 5, credentialId: typeof value.credentialId === "string" ? value.credentialId : undefined } : null; } catch { return null; } }
function decodeBase64Url(value: string) { const normalized = value.replace(/-/g,"+").replace(/_/g,"/"); const padded = normalized + "=".repeat((4-normalized.length%4)%4); return Uint8Array.from(atob(padded), char => char.charCodeAt(0)); }

export default function AppLockGuard() {
  const [locked, setLocked] = useState(false);
  const [method, setMethod] = useState<"password" | "device">("password");
  const [password, setPassword] = useState("");
  const [message, setMessage] = useState("");
  const [ready, setReady] = useState(false);
  const lastActivity = useRef(Date.now());
  const lockedRef = useRef(locked);
  lockedRef.current = locked;
  const lock = useCallback(() => { const config = readConfig(); if (config) { setMethod(config.method); setLocked(true); setPassword(""); setMessage(""); } }, []);
  useEffect(() => {
    const config = readConfig();
    if (config) { setMethod(config.method); setLocked(true); }
    setReady(true);
    const activity = () => { lastActivity.current = Date.now(); };
    const onVisibility = () => { if (document.visibilityState === "hidden") lock(); else if (readConfig() && Date.now() - lastActivity.current > readConfig()!.idleMinutes * 60000) lock(); };
    const events = ["pointerdown", "keydown", "touchstart", "scroll"];
    events.forEach(name => window.addEventListener(name, activity, { passive: true }));
    document.addEventListener("visibilitychange", onVisibility);
    const interval = window.setInterval(() => { const current = readConfig(); if (current && !lockedRef.current && Date.now() - lastActivity.current >= current.idleMinutes * 60000) lock(); }, 5000);
    return () => { events.forEach(name => window.removeEventListener(name, activity)); document.removeEventListener("visibilitychange", onVisibility); window.clearInterval(interval); };
  }, [lock]);
  async function unlock() {
    setMessage("");
    try {
      const config = readConfig();
      if (!config) { setLocked(false); return; }
      if (config.method === "password") {
        const response = await fetch("/api/account/app-lock/verify", { method: "POST", headers: { "Content-Type": "application/json" }, cache: "no-store", body: JSON.stringify({ password }) });
        const data = await response.json().catch(() => ({}));
        if (!response.ok) throw new Error(data.error || "Password verification failed.");
      } else {
        if (!config.credentialId || !navigator.credentials?.get || !window.isSecureContext) throw new Error("Device authentication is unavailable. Use account sign-in and reset app lock in settings.");
        const assertion = await navigator.credentials.get({ publicKey: { challenge: crypto.getRandomValues(new Uint8Array(32)), allowCredentials: [{ type: "public-key", id: decodeBase64Url(config.credentialId) }], userVerification: "required", timeout: 60000 } });
        if (!(assertion instanceof PublicKeyCredential) || toBase64Url(assertion.rawId) !== config.credentialId) throw new Error("Device authentication was not successful.");
      }
      setLocked(false); setPassword(""); setMessage(""); lastActivity.current = Date.now();
    } catch (error) { setMessage(error instanceof Error ? error.message : "Unable to unlock this workspace."); }
  }
  function toBase64Url(buffer: ArrayBuffer) { return btoa(String.fromCharCode(...new Uint8Array(buffer))).replace(/\+/g,"-").replace(/\//g,"_").replace(/=+$/,""); }
  if (!ready || !locked) return null;
  return <div role="dialog" aria-modal="true" aria-labelledby="app-lock-title" className="kejetia-app-lock-overlay">
    <section className="kejetia-app-lock-card">
      <div className="kejetia-app-lock-mark">{method === "device" ? <Fingerprint size={28}/> : <LockKeyhole size={28}/>}</div>
      <span className="section-kicker">KEJETIA MARKET</span><h1 id="app-lock-title">Workspace locked</h1><p>Verify to continue to your workspace.</p>
      {method === "password" && <form onSubmit={event => { event.preventDefault(); void unlock(); }}><label htmlFor="app-lock-password">Account password</label><input id="app-lock-password" type="password" autoComplete="current-password" value={password} onChange={event => setPassword(event.target.value)} autoFocus required/><button className="button button-primary" type="submit" disabled={!password}>Unlock workspace</button></form>}
      {method === "device" && <button className="button button-primary" type="button" onClick={() => void unlock()}><Fingerprint size={17}/> Unlock with device authentication</button>}
      {message && <p role="alert" className="settings-status">{message}</p>}
      <p className="kejetia-app-lock-footnote">If you cannot unlock, sign out of this browser or clear its local app-lock setting. App lock does not replace account security.</p>
    </section>
  </div>;
}
