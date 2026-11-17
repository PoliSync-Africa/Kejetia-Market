"use client";

import { useEffect, useState } from "react";
import { KeyRound, LockKeyhole, Fingerprint } from "lucide-react";

type LockConfig = { type: "passcode"; salt: string; hash: string } | { type: "passkey"; credentialId: string };
const CONFIG_KEY = "kejetia-app-lock-config";
const SESSION_KEY = "kejetia-app-lock-unlocked";
const bytesToHex = (bytes: Uint8Array) => Array.from(bytes, value => value.toString(16).padStart(2, "0")).join("");
async function derivePasscodeHash(salt: string, passcode: string) {
  const material = await crypto.subtle.importKey("raw", new TextEncoder().encode(passcode), "PBKDF2", false, ["deriveBits"]);
  const bits = await crypto.subtle.deriveBits({ name: "PBKDF2", salt: hexToBytes(salt), iterations: 310000, hash: "SHA-256" }, material, 256);
  return bytesToHex(new Uint8Array(bits));
}
const hexToBytes = (hex: string) => new Uint8Array(hex.match(/.{1,2}/g)?.map(value => parseInt(value, 16)) || []);

export default function AppLockGuard() {
  const [ready, setReady] = useState(false);
  const [locked, setLocked] = useState(false);
  const [passcode, setPasscode] = useState("");
  const [message, setMessage] = useState("");
  const [config, setConfig] = useState<LockConfig | null>(null);

  useEffect(() => {
    try {
      const raw = localStorage.getItem(CONFIG_KEY);
      const parsed = raw ? JSON.parse(raw) as LockConfig : null;
      setConfig(parsed);
      setLocked(Boolean(parsed) && sessionStorage.getItem(SESSION_KEY) !== "yes");
    } catch {
      setConfig(null);
      setLocked(false);
    } finally {
      setReady(true);
    }
  }, []);

  async function unlock() {
    if (!config) return;
    setMessage("");
    try {
      if (config.type === "passcode") {
        const hash = await derivePasscodeHash(config.salt, passcode);
        if (hash !== config.hash) {
          setMessage("That password or PIN is incorrect.");
          return;
        }
      } else {
        if (!window.PublicKeyCredential || !navigator.credentials) throw new Error("Passkey authentication is not available in this browser.");
        const credential = await navigator.credentials.get({
          publicKey: {
            challenge: crypto.getRandomValues(new Uint8Array(32)),
            allowCredentials: [{ id: hexToBytes(config.credentialId), type: "public-key" }],
            userVerification: "required",
            timeout: 60000
          }
        });
        if (!credential) throw new Error("Authentication was cancelled.");
      }
      sessionStorage.setItem(SESSION_KEY, "yes");
      setPasscode("");
      setLocked(false);
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "Unable to unlock this app.");
    }
  }

  if (!ready || !locked || !config) return null;
  return (
    <div className="app-lock-overlay" role="dialog" aria-modal="true" aria-labelledby="app-lock-title">
      <section className="app-lock-card">
        <span className="app-lock-mark"><LockKeyhole size={26}/></span>
        <p className="section-kicker">KEJETIA MARKET SECURITY</p>
        <h1 id="app-lock-title">App locked</h1>
        <p>Unlock this browser session to continue to Kejetia Market.</p>
        {config.type === "passcode" ? (
          <form onSubmit={event => { event.preventDefault(); void unlock(); }}>
            <label htmlFor="app-lock-passcode">Password or PIN</label>
            <input id="app-lock-passcode" type="password" autoComplete="current-password" value={passcode} onChange={event => setPasscode(event.target.value)} autoFocus required/>
            <button className="button button-primary" type="submit"><KeyRound size={17}/> Unlock app</button>
          </form>
        ) : (
          <button className="button button-primary" type="button" onClick={() => void unlock()}><Fingerprint size={17}/> Unlock with passkey</button>
        )}
        {message && <p role="alert" className="app-lock-message">{message}</p>}
        <small>This device/browser lock is a convenience layer, not account authentication. Clearing browser data removes it; it does not replace account sign-in or server-side permissions.</small>
      </section>
    </div>
  );
}
