"use client";

import { useEffect, useState, type FormEvent } from "react";
import Link from "next/link";
import { ArrowLeft, Copy, Fingerprint, KeyRound, ShieldCheck, ShieldOff } from "lucide-react";

type MfaStatus = {
  enabled: boolean;
  recoveryCodesRemaining: number;
  passwordAvailable: boolean;
};

export default function AccountAuthenticatorSettingsPage() {
  const [loading, setLoading] = useState(true);
  const [signedIn, setSignedIn] = useState(false);
  const [status, setStatus] = useState<MfaStatus | null>(null);
  const [currentPassword, setCurrentPassword] = useState("");
  const [setupCode, setSetupCode] = useState("");
  const [secret, setSecret] = useState("");
  const [otpauthUri, setOtpauthUri] = useState("");
  const [recoveryCodes, setRecoveryCodes] = useState<string[]>([]);
  const [disableOpen, setDisableOpen] = useState(false);
  const [disablePassword, setDisablePassword] = useState("");
  const [disableCode, setDisableCode] = useState("");
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const [enabledJustNow, setEnabledJustNow] = useState(false);
  const [signedOut, setSignedOut] = useState(false);

  useEffect(() => {
    let active = true;
    async function loadStatus() {
      setLoading(true);
      try {
        const response = await fetch("/api/account/mfa", {
          cache: "no-store",
          credentials: "same-origin"
        });
        const data = await response.json().catch(() => ({}));
        if (!active) return;
        if (!response.ok) {
          setSignedIn(false);
          setStatus(null);
          return;
        }
        setSignedIn(true);
        setStatus({
          enabled: data.enabled === true,
          recoveryCodesRemaining: Number(data.recoveryCodesRemaining || 0),
          passwordAvailable: data.passwordAvailable === true
        });
      } catch {
        if (active) {
          setSignedIn(false);
          setStatus(null);
        }
      } finally {
        if (active) setLoading(false);
      }
    }
    void loadStatus();
    return () => { active = false; };
  }, []);

  async function startSetup(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setBusy(true);
    setMessage("");
    try {
      const response = await fetch("/api/account/mfa/setup", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "same-origin",
        cache: "no-store",
        body: JSON.stringify({ action: "start", currentPassword })
      });
      const data = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(data.error || "Authenticator setup could not be started.");
      setSecret(String(data.secret || ""));
      setOtpauthUri(String(data.otpauthUri || ""));
      setSetupCode("");
      setCurrentPassword("");
      setMessage("Add this key to your authenticator app, then enter the current six-digit code to confirm setup.");
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "Authenticator setup could not be started.");
    } finally {
      setBusy(false);
    }
  }

  async function confirmSetup(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!/^\d{6}$/.test(setupCode)) {
      setMessage("Enter the six-digit code shown by your authenticator app.");
      return;
    }
    setBusy(true);
    setMessage("");
    try {
      const response = await fetch("/api/account/mfa/setup", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "same-origin",
        cache: "no-store",
        body: JSON.stringify({ action: "confirm", code: setupCode })
      });
      const data = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(data.error || "Authenticator setup could not be confirmed.");
      setRecoveryCodes(Array.isArray(data.recoveryCodes) ? data.recoveryCodes.filter((value: unknown): value is string => typeof value === "string") : []);
      setSecret("");
      setOtpauthUri("");
      setSetupCode("");
      setEnabledJustNow(true);
      setSignedOut(true);
      setStatus(current => current ? { ...current, enabled: true, recoveryCodesRemaining: 10 } : { enabled: true, recoveryCodesRemaining: 10, passwordAvailable: true });
      setMessage(data.message || "Authenticator MFA enabled.");
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "Authenticator setup could not be confirmed.");
    } finally {
      setBusy(false);
    }
  }

  async function disableMfa(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setBusy(true);
    setMessage("");
    try {
      const response = await fetch("/api/account/mfa", {
        method: "DELETE",
        headers: { "Content-Type": "application/json" },
        credentials: "same-origin",
        cache: "no-store",
        body: JSON.stringify({ currentPassword: disablePassword, code: disableCode })
      });
      const data = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(data.error || "Authenticator MFA could not be disabled.");
      setStatus(current => current ? { ...current, enabled: false, recoveryCodesRemaining: 0 } : null);
      setDisablePassword("");
      setDisableCode("");
      setDisableOpen(false);
      setSignedOut(true);
      setMessage(data.message || "Authenticator MFA disabled. Sign in again to continue.");
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "Authenticator MFA could not be disabled.");
    } finally {
      setBusy(false);
    }
  }

  async function copyRecoveryCodes() {
    const text = recoveryCodes.join("\n");
    try {
      await navigator.clipboard.writeText(text);
      setMessage("Recovery codes copied. Store them in a private, secure place.");
    } catch {
      setMessage("Copy is unavailable in this browser. Select the codes and save them securely.");
    }
  }

  return (
    <main className="settings-page">
      <Link href="/settings/security" className="back-link"><ArrowLeft size={16} /> Back to password &amp; sign-in security</Link>
      <header className="settings-heading">
        <span className="section-kicker">ACCOUNT SECURITY</span>
        <h1>Authenticator MFA</h1>
        <p>Protect your Kejetia account with a time-based authenticator code in addition to your password.</p>
      </header>

      {loading ? (
        <section className="settings-card"><p role="status">Checking your account security…</p></section>
      ) : !signedIn ? (
        <section className="settings-card">
          <h2><KeyRound size={18} /> Sign in required</h2>
          <p>Sign in before you can enable or manage account-level authenticator MFA.</p>
          <Link href="/account" className="button button-primary">Go to sign in</Link>
        </section>
      ) : signedOut && !recoveryCodes.length ? (
        <section className="settings-card">
          <h2><ShieldCheck size={18} /> Sign in again</h2>
          <p>{message || "Your security settings changed and all existing sessions were signed out."}</p>
          <Link href="/account" className="button button-primary">Continue to sign in</Link>
        </section>
      ) : enabledJustNow && recoveryCodes.length > 0 ? (
        <section className="settings-card">
          <h2><ShieldCheck size={18} /> Authenticator MFA enabled</h2>
          <p><strong>Save these recovery codes now.</strong> Each code can be used once if you cannot access your authenticator. They are shown only during this setup and are not stored in readable form by Kejetia Online Mall.</p>
          <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(150px, 1fr))", gap: 8, margin: "16px 0" }}>
            {recoveryCodes.map(code => <code key={code} style={{ display: "block", border: "1px solid var(--border-color, #ddd)", borderRadius: 8, padding: 10, textAlign: "center", fontWeight: 700 }}>{code}</code>)}
          </div>
          <div className="settings-footer">
            <button type="button" className="button button-soft" onClick={() => void copyRecoveryCodes()}><Copy size={16} /> Copy recovery codes</button>
            <Link href="/account" className="button button-primary">Sign in again</Link>
          </div>
          {message && <p role="status" className="settings-status">{message}</p>}
        </section>
      ) : status?.enabled ? (
        <section className="settings-card">
          <h2><ShieldCheck size={18} /> Authenticator MFA is enabled</h2>
          <p>Your password is no longer enough to sign in. You must also enter a fresh six-digit authenticator code or an unused recovery code.</p>
          <p><strong>Unused recovery codes remaining:</strong> {status.recoveryCodesRemaining}</p>
          <button type="button" className="button button-soft" onClick={() => setDisableOpen(value => !value)} disabled={busy}><ShieldOff size={16} /> {disableOpen ? "Cancel disable" : "Disable authenticator MFA"}</button>
          {disableOpen && (
            <form className="form-stack" onSubmit={disableMfa} style={{ marginTop: 18 }}>
              <p>Disabling MFA requires your current account password and a fresh authenticator code or unused recovery code. All active sessions will be signed out.</p>
              <label>Current account password<input type="password" value={disablePassword} onChange={event => setDisablePassword(event.target.value)} autoComplete="current-password" maxLength={128} required disabled={busy} /></label>
              <label>Authenticator or recovery code<input value={disableCode} onChange={event => setDisableCode(event.target.value)} autoComplete="one-time-code" maxLength={64} required disabled={busy} /></label>
              <button type="submit" className="button button-danger" disabled={busy}>{busy ? "Verifying…" : "Disable MFA and sign out everywhere"}</button>
            </form>
          )}
          {message && <p role="status" className="settings-status">{message}</p>}
        </section>
      ) : secret ? (
        <section className="settings-card">
          <h2><Fingerprint size={18} /> Add this account to your authenticator</h2>
          <p>In Google Authenticator, Microsoft Authenticator, 1Password, or another TOTP-compatible app, add an account manually using the key below. Use the app’s current six-digit code to confirm enrollment within 10 minutes.</p>
          <label>Authenticator setup key
            <input readOnly value={secret} onFocus={event => event.currentTarget.select()} autoComplete="off" />
          </label>
          <label>Authenticator URI
            <textarea readOnly value={otpauthUri} onFocus={event => event.currentTarget.select()} rows={3} />
          </label>
          <form className="form-stack" onSubmit={confirmSetup}>
            <label>Six-digit authenticator code
              <input inputMode="numeric" autoComplete="one-time-code" pattern="[0-9]{6}" maxLength={6} value={setupCode} onChange={event => setSetupCode(event.target.value.replace(/\D/g, "").slice(0, 6))} required disabled={busy} />
            </label>
            <button type="submit" className="button button-primary" disabled={busy || setupCode.length !== 6}>{busy ? "Verifying…" : "Confirm and enable MFA"}</button>
          </form>
          {message && <p role="status" className="settings-status">{message}</p>}
        </section>
      ) : (
        <section className="settings-card">
          <h2><Fingerprint size={18} /> Enable authenticator MFA</h2>
          <p>After enabling, every new password or Google sign-in will require a second factor. Enabling MFA signs out existing sessions on all devices.</p>
          {!status?.passwordAvailable && <p><strong>Before setup:</strong> this account has no password yet. Use password recovery to set one, then sign in again to enable MFA.</p>}
          <form className="form-stack" onSubmit={startSetup}>
            <label>Current account password
              <input type="password" value={currentPassword} onChange={event => setCurrentPassword(event.target.value)} autoComplete="current-password" maxLength={128} required disabled={busy || !status?.passwordAvailable} />
            </label>
            <button type="submit" className="button button-primary" disabled={busy || !status?.passwordAvailable}>{busy ? "Preparing…" : "Start authenticator setup"}</button>
          </form>
          {message && <p role="status" className="settings-status">{message}</p>}
        </section>
      )}

      <section className="settings-card">
        <h2><ShieldCheck size={18} /> Security details</h2>
        <p>Authenticator secrets are encrypted at rest. Login codes are time-based, replay-protected, and rate-limited. Recovery codes are stored as hashes and are single-use.</p>
        <p>The browser-local app lock is separate and does not replace account-level MFA.</p>
      </section>
    </main>
  );
}
