"use client";

import { FormEvent, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";

function generateSystemPassword() {
  const upper = "ABCDEFGHJKLMNPQRSTUVWXYZ";
  const lower = "abcdefghijkmnopqrstuvwxyz";
  const numbers = "23456789";
  const symbols = "!@#$%*-_";
  const all = upper + lower + numbers + symbols;
  const bytes = new Uint8Array(20);
  window.crypto.getRandomValues(bytes);
  const chars = [
    upper[bytes[0] % upper.length],
    lower[bytes[1] % lower.length],
    numbers[bytes[2] % numbers.length],
    symbols[bytes[3] % symbols.length],
  ];
  for (let i = 4; i < bytes.length; i++) chars.push(all[bytes[i] % all.length]);
  for (let i = chars.length - 1; i > 0; i--) {
    const j = bytes[i % bytes.length] % (i + 1);
    [chars[i], chars[j]] = [chars[j], chars[i]];
  }
  return chars.join("");
}

export default function ActivateAdvertiserPage() {
  const router = useRouter();
  const [email, setEmail] = useState("");
  const [firstName, setFirstName] = useState("");
  const [surname, setSurname] = useState("");
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [passwordChoice, setPasswordChoice] = useState<"system" | "custom">("system");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    setPassword(generateSystemPassword());
    const token = new URLSearchParams(window.location.search).get("token") || "";
    if (!token) {
      setError("Invitation token is missing. Use the full invitation link sent by Kejetia Market.");
      return;
    }
    fetch(`/api/advertiser/activate?token=${encodeURIComponent(token)}`, { cache: "no-store" })
      .then(async response => {
        const data = await response.json().catch(() => ({}));
        if (!response.ok) throw new Error(data.error || "Unable to verify invitation.");
        setEmail(data.email || "");
      })
      .catch(reason => setError(reason instanceof Error ? reason.message : "Unable to verify invitation."));
  }, []);

  function choosePassword(choice: "system" | "custom") {
    setPasswordChoice(choice);
    setCopied(false);
    if (choice === "custom") {
      setPassword("");
      setConfirm("");
    } else {
      const generated = generateSystemPassword();
      setPassword(generated);
      setConfirm(generated);
    }
  }

  async function copySystemPassword() {
    try {
      await navigator.clipboard.writeText(password);
      setCopied(true);
    } catch {
      setError("Copy was blocked by your browser. Select and copy the generated password manually.");
    }
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError("");
    const token = new URLSearchParams(window.location.search).get("token") || "";
    if (!token) {
      setError("Invitation token is missing. Use the full invitation link sent by Kejetia Market.");
      return;
    }
    if (password.length < 8 || password.length > 128) {
      setError("Password must be 8–128 characters.");
      return;
    }
    if (passwordChoice === "custom" && password !== confirm) {
      setError("Passwords do not match.");
      return;
    }
    setBusy(true);
    try {
      const response = await fetch("/api/advertiser/activate", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ token, firstName, surname, password }),
      });
      const result = await response.json().catch(() => ({}));
      if (!response.ok) {
        setError(result.error || "Unable to activate this account.");
        return;
      }
      router.replace(result.redirectTo || "/advertise");
    } catch {
      setError("Connection failed. Please try again.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <main className="app-page">
      <div className="app-shell" style={{ maxWidth: 560 }}>
        <Link href="/" className="back-link">Kejetia Market</Link>
        <section className="dashboard-card">
          <span className="section-kicker">BUSINESS ADVERTISING</span>
          <h1>Activate your advertiser account</h1>
          <p>Your login username is generated automatically from the company email on its application. Choose to keep the secure system-generated password or create your own. This invitation link is single-use and expires after 72 hours.</p>
          {email && (
            <div className="form-stack">
              <label htmlFor="advertiser-login-email">Generated login username</label>
              <input id="advertiser-login-email" value={email} readOnly aria-readonly="true" />
              <p className="muted-copy">Use this email address to sign in after activation.</p>
            </div>
          )}
          {error && <div className="form-message form-error" role="alert">{error}</div>}
          <form className="form-stack" onSubmit={submit}>
            <input autoComplete="given-name" placeholder="First name" value={firstName} onChange={e => setFirstName(e.target.value)} maxLength={60} required disabled={busy} />
            <input autoComplete="family-name" placeholder="Surname" value={surname} onChange={e => setSurname(e.target.value)} maxLength={60} required disabled={busy} />

            <fieldset className="form-stack" style={{ border: "1px solid var(--border-color, #ddd)", borderRadius: 10, padding: 14 }}>
              <legend>Choose your password</legend>
              <label style={{ display: "flex", gap: 8, alignItems: "flex-start" }}>
                <input type="radio" name="password-choice" checked={passwordChoice === "system"} onChange={() => choosePassword("system")} disabled={busy} />
                <span><strong>Keep system-generated password</strong><br /><span className="muted-copy">A strong password generated for this activation session.</span></span>
              </label>
              <label style={{ display: "flex", gap: 8, alignItems: "flex-start" }}>
                <input type="radio" name="password-choice" checked={passwordChoice === "custom"} onChange={() => choosePassword("custom")} disabled={busy} />
                <span><strong>Create my own password</strong><br /><span className="muted-copy">Choose a password you can remember (8–128 characters).</span></span>
              </label>
            </fieldset>

            {passwordChoice === "system" ? (
              <div className="form-stack">
                <label htmlFor="generated-advertiser-password">Your system-generated password</label>
                <input id="generated-advertiser-password" value={password} readOnly aria-readonly="true" autoComplete="off" />
                <button type="button" className="button button-secondary" onClick={copySystemPassword} disabled={busy || !password}>{copied ? "Copied password" : "Copy generated password"}</button>
                <p className="muted-copy">Save this password in a secure place before continuing. For security, it will not be shown again after activation.</p>
              </div>
            ) : (
              <>
                <input type="password" autoComplete="new-password" placeholder="Create password (8–128 characters)" value={password} onChange={e => setPassword(e.target.value)} minLength={8} maxLength={128} required disabled={busy} />
                <input type="password" autoComplete="new-password" placeholder="Confirm password" value={confirm} onChange={e => setConfirm(e.target.value)} minLength={8} maxLength={128} required disabled={busy} />
              </>
            )}
            <button className="button button-primary" disabled={busy || !email || !password}>{busy ? "Activating…" : "Activate advertiser account"}</button>
          </form>
          <p className="muted-copy">If you already have an account with this email, sign in and contact support to link advertiser access.</p>
        </section>
      </div>
    </main>
  );
}
