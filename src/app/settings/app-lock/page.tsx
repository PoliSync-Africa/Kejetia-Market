"use client";

import { useEffect, useState, type FormEvent } from "react";
import Link from "next/link";
import { ArrowLeft, Fingerprint, KeyRound, LockKeyhole, ShieldCheck, Trash2 } from "lucide-react";

type PasscodeConfig = { type: "passcode"; salt: string; hash: string };
type PasskeyConfig = { type: "passkey"; credentialId: string };
type LockConfig = PasscodeConfig | PasskeyConfig;
const CONFIG_KEY = "kejetia-app-lock-config";
const bytesToHex = (bytes: Uint8Array) => Array.from(bytes, value => value.toString(16).padStart(2, "0")).join("");
async function derivePasscodeHash(salt: string, passcode: string) {
  const material = await crypto.subtle.importKey("raw", new TextEncoder().encode(passcode), "PBKDF2", false, ["deriveBits"]);
  const bits = await crypto.subtle.deriveBits({ name: "PBKDF2", salt: new Uint8Array(salt.match(/.{1,2}/g)?.map(value => parseInt(value, 16)) || []), iterations: 310000, hash: "SHA-256" }, material, 256);
  return bytesToHex(new Uint8Array(bits));
}

export default function AppLockSettingsPage() {
  const [mode, setMode] = useState<"passcode" | "passkey">("passcode");
  const [passcode, setPasscode] = useState("");
  const [confirmPasscode, setConfirmPasscode] = useState("");
  const [configured, setConfigured] = useState<LockConfig | null>(null);
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    try {
      const raw = localStorage.getItem(CONFIG_KEY);
      if (raw) setConfigured(JSON.parse(raw) as LockConfig);
    } catch { setConfigured(null); }
  }, []);

  async function savePasscode(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setMessage("");
    if (passcode.length < 8) { setMessage("Use at least 8 characters for a password or a PIN of at least 8 digits."); return; }
    if (passcode !== confirmPasscode) { setMessage("The two entries do not match."); return; }
    setBusy(true);
    try {
      const salt = bytesToHex(crypto.getRandomValues(new Uint8Array(16)));
      const hash = await derivePasscodeHash(salt, passcode);
      const next: PasscodeConfig = { type: "passcode", salt, hash };
      localStorage.setItem(CONFIG_KEY, JSON.stringify(next));
      sessionStorage.removeItem("kejetia-app-lock-unlocked");
      setConfigured(next); setPasscode(""); setConfirmPasscode("");
      setMessage("App lock enabled for this browser. Reload the page to test the lock.");
    } catch { setMessage("Could not save app-lock settings in this browser."); }
    finally { setBusy(false); }
  }

  async function registerPasskey() {
    setBusy(true); setMessage("");
    try {
      if (!window.isSecureContext || !window.PublicKeyCredential || !navigator.credentials) throw new Error("Passkeys require a supported browser on HTTPS.");
      const credential = await navigator.credentials.create({
        publicKey: {
          challenge: crypto.getRandomValues(new Uint8Array(32)),
          rp: { name: "Kejetia Market", id: window.location.hostname },
          user: { id: crypto.getRandomValues(new Uint8Array(16)), name: "local-app-lock", displayName: "Kejetia Market app lock" },
          pubKeyCredParams: [{ type: "public-key", alg: -7 }, { type: "public-key", alg: -257 }],
          authenticatorSelection: { authenticatorAttachment: "platform", userVerification: "required", residentKey: "preferred" },
          timeout: 60000,
          attestation: "none"
        }
      });
      if (!(credential instanceof PublicKeyCredential)) throw new Error("Passkey registration was cancelled.");
      const next: PasskeyConfig = { type: "passkey", credentialId: bytesToHex(new Uint8Array(credential.rawId)) };
      localStorage.setItem(CONFIG_KEY, JSON.stringify(next));
      sessionStorage.removeItem("kejetia-app-lock-unlocked");
      setConfigured(next);
      setMessage("Device passkey enabled for this browser. Reload the page to test the lock.");
    } catch (error) { setMessage(error instanceof Error ? error.message : "Could not register a device passkey."); }
    finally { setBusy(false); }
  }

  function disableLock() {
    if (!window.confirm("Turn off the app lock on this browser?")) return;
    localStorage.removeItem(CONFIG_KEY);
    sessionStorage.removeItem("kejetia-app-lock-unlocked");
    setConfigured(null); setMessage("App lock disabled on this browser.");
  }

  return <main className="settings-page">
    <Link href="/settings" className="back-link"><ArrowLeft size={16}/> Back to settings</Link>
    <header className="settings-heading"><span className="section-kicker">WORKSPACE SECURITY</span><h1>App lock</h1><p>Protect the app on this browser with a password/PIN or your device's platform authenticator.</p></header>
    <section className="settings-card">
      <h2><LockKeyhole size={18}/> Current protection</h2>
      <p>{configured ? configured.type === "passkey" ? "A device passkey is configured on this browser." : "A password/PIN is configured on this browser." : "No app lock is currently enabled on this browser."}</p>
      <div className="form-stack"><label>Protection method<select value={mode} onChange={event => setMode(event.target.value as "passcode" | "passkey")} disabled={busy}><option value="passcode">Password or PIN</option><option value="passkey">Device passkey / biometrics</option></select></label></div>
      {mode === "passcode" ? <form className="form-stack" onSubmit={event => void savePasscode(event)}><label>New password or PIN<input type="password" value={passcode} onChange={event => setPasscode(event.target.value)} minLength={8} autoComplete="new-password" required disabled={busy}/></label><label>Confirm password or PIN<input type="password" value={confirmPasscode} onChange={event => setConfirmPasscode(event.target.value)} minLength={8} autoComplete="new-password" required disabled={busy}/></label><button type="submit" className="button button-primary" disabled={busy}>{busy ? "Saving…" : "Enable password/PIN lock"}</button></form> : <div className="form-stack"><p><Fingerprint size={16}/> Uses a platform authenticator when supported, such as device biometrics or a device PIN. Availability depends on the browser and device.</p><button type="button" className="button button-primary" disabled={busy} onClick={() => void registerPasskey()}>{busy ? "Waiting for device…" : "Register device authenticator"}</button></div>}
      {configured && <button type="button" className="button button-soft" disabled={busy} onClick={disableLock}><Trash2 size={16}/> Disable app lock</button>}
      {message && <p role="status" className="settings-status">{message}</p>}
    </section>
    <section className="settings-card"><h2><ShieldCheck size={18}/> Important security note</h2><p>This is a device/browser convenience lock, not account authentication. Its settings are stored locally and can be bypassed by clearing browser data or using another browser/device. Continue to use your account password, MFA, and device screen lock for sensitive information. The device-authenticator flow is local-only and does not register a server-verified account passkey.</p></section>
  </main>;
}
