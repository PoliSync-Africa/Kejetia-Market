"use client";

import { FormEvent, useEffect, useState } from "react";
import Link from "next/link";
import { ArrowLeft, Fingerprint, KeyRound, ShieldCheck } from "lucide-react";

export default function AccountSecurityPage() {
  const [checking, setChecking] = useState(true);
  const [signedIn, setSignedIn] = useState(false);
  const [currentPassword, setCurrentPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState(false);
  const [message, setMessage] = useState("");

  useEffect(() => {
    let active = true;
    fetch("/api/auth/me", { cache: "no-store", credentials: "same-origin" })
      .then(async response => {
        const data = await response.json().catch(() => ({}));
        if (active) setSignedIn(response.ok && data?.authenticated === true && Boolean(data?.user));
      })
      .catch(() => { if (active) setSignedIn(false); })
      .finally(() => { if (active) setChecking(false); });
    return () => { active = false; };
  }, []);

  async function changePassword(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setMessage("");
    if (newPassword.length < 8 || newPassword.length > 128) {
      setMessage("Your new password must be between 8 and 128 characters.");
      return;
    }
    if (newPassword !== confirmPassword) {
      setMessage("The new passwords do not match.");
      return;
    }
    setBusy(true);
    try {
      const response = await fetch("/api/account/password", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "same-origin",
        cache: "no-store",
        body: JSON.stringify({ currentPassword, newPassword, confirmPassword })
      });
      const data = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(data.error || "Your password could not be updated.");
      setCurrentPassword("");
      setNewPassword("");
      setConfirmPassword("");
      setDone(true);
      setMessage(data.message || "Your password has been updated. Sign in again to continue.");
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "Your password could not be updated.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <main className="settings-page">
      <Link href="/settings" className="back-link"><ArrowLeft size={16} /> Back to settings</Link>
      <header className="settings-heading">
        <span className="section-kicker">WORKSPACE SECURITY</span>
        <h1>Password &amp; sign-in security</h1>
        <p>Update your account password and find the right security controls for this device.</p>
      </header>

      {checking ? (
        <section className="settings-card"><p role="status">Checking your account session…</p></section>
      ) : !signedIn ? (
        <section className="settings-card">
          <h2><KeyRound size={18} /> Sign in to manage your password</h2>
          <p>Changing a password requires an active account session. If you have forgotten your password, use the recovery flow instead.</p>
          <div className="settings-footer">
            <Link href="/account" className="button button-primary">Sign in</Link>
            <Link href="/forgot-password" className="button button-soft">Recover password</Link>
          </div>
        </section>
      ) : done ? (
        <section className="settings-card">
          <h2><ShieldCheck size={18} /> Password updated</h2>
          <p role="status">{message}</p>
          <p>For your protection, all active account sessions were invalidated. Sign in with your new password to continue.</p>
          <Link href="/account" className="button button-primary">Go to sign in</Link>
        </section>
      ) : (
        <section className="settings-card">
          <h2><KeyRound size={18} /> Change account password</h2>
          <p>Use a password you do not use on other websites. Password changes sign this account out on all devices.</p>
          <form className="form-stack" onSubmit={changePassword}>
            <label>Current password
              <input type="password" autoComplete="current-password" value={currentPassword} onChange={event => setCurrentPassword(event.target.value)} maxLength={128} required disabled={busy} />
            </label>
            <label>New password
              <input type="password" autoComplete="new-password" value={newPassword} onChange={event => setNewPassword(event.target.value)} minLength={8} maxLength={128} aria-describedby="new-password-guidance" required disabled={busy} />
              <small id="new-password-guidance">Use 8–128 characters. Do not reuse your current password.</small>
            </label>
            <label>Confirm new password
              <input type="password" autoComplete="new-password" value={confirmPassword} onChange={event => setConfirmPassword(event.target.value)} minLength={8} maxLength={128} required disabled={busy} />
            </label>
            <button type="submit" className="button button-primary" disabled={busy}>{busy ? "Updating password…" : "Update password and sign out everywhere"}</button>
          </form>
          {message && <p className="settings-status" role="status">{message}</p>}
          <p className="muted">Forgot your current password? <Link href="/forgot-password">Use password recovery</Link>.</p>
        </section>
      )}

      <section className="settings-card">
        <h2><Fingerprint size={18} /> Device authenticator &amp; app lock</h2>
        <p>Configure a password/PIN lock or a platform authenticator for this browser or device.</p>
        <p><strong>Important:</strong> this is a device-local convenience lock. It is not account-level two-factor authentication and does not replace your account password.</p>
        <Link href="/settings/mfa" className="button button-primary">Manage account authenticator MFA</Link>
        <Link href="/settings/app-lock" className="button button-soft">Open device authenticator settings</Link>
      </section>

      <section className="settings-card">
        <h2><ShieldCheck size={18} /> Account recovery</h2>
        <p>Use recovery if you forgot your password or cannot verify your current password.</p>
        <Link href="/forgot-password" className="button button-soft">Recover account password</Link>
      </section>
    </main>
  );
}
