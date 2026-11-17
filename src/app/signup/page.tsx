"use client";

import "../seller-registration-responsive.css";
import { FormEvent, useMemo, useState } from "react";
import Link from "next/link";
import { trackMarketplaceEvent } from "@/lib/analytics-client";
import { formatGhanaMobileInput, normalizeGhanaMobilePhone } from "@/lib/ghana-mobile";
import { ArrowLeft, CheckCircle2, Circle, Eye, EyeOff, ShieldCheck, Store, ChevronRight } from "lucide-react";

const LEGAL_VERSION = "2026-10-27";

export default function BuyerSignupPage() {
  const [form, setForm] = useState({ firstName: "", surname: "", email: "", phone: "", password: "", confirmPassword: "", dateOfBirth: "", legalConsent: false });
  const [step, setStep] = useState(0);
  const [emailChallengeId, setEmailChallengeId] = useState("");
  const [emailToken, setEmailToken] = useState("");
  const [emailCode, setEmailCode] = useState("");
  const [emailVerified, setEmailVerified] = useState(false);
  const [phoneChallengeId, setPhoneChallengeId] = useState("");
  const [phoneToken, setPhoneToken] = useState("");
  const [phoneCode, setPhoneCode] = useState("");
  const [phoneVerified, setPhoneVerified] = useState(false);
  const [busy, setBusy] = useState(false);
  const [otpBusy, setOtpBusy] = useState(false);
  const [googleBusy, setGoogleBusy] = useState(false);
  const [googleError, setGoogleError] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);
  const [message, setMessage] = useState("");
  const [error, setError] = useState(false);

  const validEmail = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(form.email.trim());
  const hasPhone = form.phone.trim().length > 0;
  const validPhone = !hasPhone || normalizeGhanaMobilePhone(form.phone) !== null;
  const maxBirthDate = useMemo(() => new Date(Date.UTC(new Date().getUTCFullYear() - 18, new Date().getUTCMonth(), new Date().getUTCDate())).toISOString().slice(0, 10), []);
  const passwordRules = [
    { label: "8–128 characters", met: form.password.length >= 8 && form.password.length <= 128 },
    { label: "One uppercase letter", met: /[A-Z]/.test(form.password) },
    { label: "One lowercase letter", met: /[a-z]/.test(form.password) },
    { label: "One number", met: /[0-9]/.test(form.password) },
    { label: "One special character", met: /[^A-Za-z0-9]/.test(form.password) },
  ];

  async function beginGoogleSignup() {
    setGoogleError("");
    if (!form.legalConsent) {
      setGoogleError("Please accept the Terms and Conditions to continue with Google.");
      return;
    }

    setGoogleBusy(true);
    try {
      const response = await fetch("/api/auth/google/start", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "same-origin",
        cache: "no-store",
        body: JSON.stringify({ intent: "signup", legalConsent: true, legalVersion: LEGAL_VERSION }),
      });
      const data = await response.json().catch(() => ({}));
      if (!response.ok || typeof data.url !== "string" || !data.url.startsWith("https://accounts.google.com/")) {
        throw new Error(data.error || "Google sign-up is unavailable. Please try again.");
      }
      window.location.assign(data.url);
    } catch (e) {
      setGoogleError(e instanceof Error ? e.message : "Could not start Google sign-up.");
      setGoogleBusy(false);
    }
  }

  function updateEmail(value: string) {
    setForm(current => ({ ...current, email: value }));
    setEmailChallengeId(""); setEmailToken(""); setEmailCode(""); setEmailVerified(false);
    setPhoneChallengeId(""); setPhoneToken(""); setPhoneCode(""); setPhoneVerified(false);
    setMessage("");
  }
  function updatePhone(value: string) {
    setForm(current => ({ ...current, phone: formatGhanaMobileInput(value) }));
    setPhoneChallengeId(""); setPhoneToken(""); setPhoneCode(""); setPhoneVerified(false);
    setMessage("");
  }

  async function requestCode(kind: "email" | "phone") {
    setOtpBusy(true); setMessage(""); setError(false);
    try {
      const emailEndpoint = "/api/seller/email-verification/request";
      const phoneEndpoint = "/api/seller/phone-verification/request";
      const response = await fetch(kind === "email" ? emailEndpoint : phoneEndpoint, {
        method: "POST", headers: { "Content-Type": "application/json" }, credentials: "same-origin", cache: "no-store",
        body: JSON.stringify(kind === "email" ? { email: form.email.trim() } : {
          email: form.email.trim(), phone: form.phone.trim(), emailVerificationChallengeId: emailChallengeId, emailVerificationToken: emailToken,
        }),
      });
      const data = await response.json().catch(() => ({}));
      if (!response.ok || typeof data.challengeId !== "string") throw new Error(data.error || "We couldn't send the verification code. Please try again.");
      if (kind === "email") {
        setEmailChallengeId(data.challengeId); setEmailToken(""); setEmailCode(""); setEmailVerified(false);
        setPhoneChallengeId(""); setPhoneToken(""); setPhoneCode(""); setPhoneVerified(false);
      } else {
        setPhoneChallengeId(data.challengeId); setPhoneToken(""); setPhoneCode(""); setPhoneVerified(false);
      }
      setMessage(data.message || (kind === "email" ? "Email verification code sent." : "Mobile verification code sent."));
    } catch (e) {
      setError(true); setMessage(e instanceof Error ? e.message : "We couldn't send the verification code.");
    } finally { setOtpBusy(false); }
  }

  async function verifyCode(kind: "email" | "phone") {
    setOtpBusy(true); setMessage(""); setError(false);
    try {
      const response = await fetch(kind === "email" ? "/api/seller/email-verification/verify" : "/api/seller/phone-verification/verify", {
        method: "POST", headers: { "Content-Type": "application/json" }, credentials: "same-origin", cache: "no-store",
        body: JSON.stringify(kind === "email"
          ? { email: form.email.trim(), challengeId: emailChallengeId, code: emailCode }
          : { challengeId: phoneChallengeId, code: phoneCode }),
      });
      const data = await response.json().catch(() => ({}));
      if (!response.ok || data.verified !== true || typeof data.verificationToken !== "string") throw new Error(data.error || "That code could not be verified. Check it and try again.");
      if (kind === "email") {
        setEmailToken(data.verificationToken); setEmailVerified(true);
        setPhoneChallengeId(""); setPhoneToken(""); setPhoneCode(""); setPhoneVerified(false);
        setMessage("Email address verified.");
      } else {
        setPhoneToken(data.verificationToken); setPhoneVerified(true); setMessage("Ghana mobile number verified.");
      }
    } catch (e) {
      setError(true); setMessage(e instanceof Error ? e.message : "Verification failed.");
    } finally { setOtpBusy(false); }
  }

  function continueStep(event: FormEvent<HTMLFormElement>) {
    event.preventDefault(); setMessage(""); setError(false);
    if (step === 0) {
      if (!emailVerified || !emailChallengeId || !emailToken) {
        setError(true); setMessage("Verify your email address before continuing."); return;
      }
      if (hasPhone && !validPhone) {
        setError(true); setMessage("Enter a valid Ghana mobile number, such as 0241234567 or +233241234567, or leave it blank and verify it later."); return;
      }
      setStep(1); return;
    }
    if (step === 1) {
      if (!passwordRules.every(rule => rule.met)) {
        setError(true); setMessage("Your password does not meet all the requirements."); return;
      }
      if (form.password !== form.confirmPassword) {
        setError(true); setMessage("Your passwords do not match."); return;
      }
      setStep(2);
    }
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault(); setMessage(""); setError(false);
    if (!emailVerified || !emailChallengeId || !emailToken) {
      setError(true); setMessage("Verify your email address before creating your account."); return;
    }
    if (hasPhone && !validPhone) {
      setError(true); setMessage("Enter a valid 10-digit Ghana mobile number, or leave it blank and verify it later."); return;
    }
    if (form.password !== form.confirmPassword) {
      setError(true); setMessage("Your passwords do not match."); return;
    }
    if (!passwordRules.every(rule => rule.met)) {
      setError(true); setMessage("Your password does not meet all the requirements."); return;
    }
    setBusy(true);
    try {
      const response = await fetch("/api/auth/signup", {
        method: "POST", headers: { "Content-Type": "application/json" }, credentials: "same-origin", cache: "no-store",
        body: JSON.stringify({
          firstName: form.firstName.trim(), surname: form.surname.trim(), email: form.email.trim(), phone: form.phone.trim(),
          emailVerificationChallengeId: emailChallengeId, emailVerificationToken: emailToken,
          phoneVerificationChallengeId: phoneChallengeId, phoneVerificationToken: phoneToken,
          password: form.password, dateOfBirth: form.dateOfBirth, accountType: "buyer",
          legalConsent: form.legalConsent, legalVersion: LEGAL_VERSION,
        }),
      });
      const data = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(data.error || "We couldn't create your account. Please review the form and try again.");
      void trackMarketplaceEvent("sign_up");
      const requestedReturnTo = new URLSearchParams(window.location.search).get("returnTo");
      const safeReturnTo = ["/cart", "/?saved=1", "/?notifications=1"].includes(requestedReturnTo || "") ? requestedReturnTo : null;
      window.location.assign(safeReturnTo || "/");
    } catch (e) {
      setError(true); setMessage(e instanceof Error ? e.message : "We couldn't reach the account service. Check your connection and try again.");
    } finally { setBusy(false); }
  }

  return <main className="app-page account-auth-wallpaper seller-registration-wallpaper buyer-signup-page">
    <div className="app-shell" style={{ maxWidth: 760, paddingTop: 28, paddingBottom: 48 }}>
      <Link className="back-link" href="/"><ArrowLeft size={16}/> Back to shopping</Link>
      <section className="account-card" style={{ width: "100%", maxWidth: 620, margin: "20px auto 0", padding: "clamp(22px, 4vw, 36px)" }}>
        <div style={{ display: "flex", flexDirection: "column", alignItems: "center", gap: 8, marginBottom: 18 }}>
          <span aria-hidden="true" style={{ display: "grid", placeItems: "center", width: 58, height: 58, borderRadius: 18, background: "linear-gradient(145deg, #ff8a24 0%, #ed5b00 100%)", boxShadow: "0 8px 20px rgba(237,91,0,.22)" }}>
            <svg width="34" height="34" viewBox="0 0 40 40" fill="none" focusable="false">
              <path d="M7 16.5 10.2 8h19.6l3.2 8.5" stroke="white" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round"/>
              <path d="M6 16.5h28v15H6z" fill="white" fillOpacity=".16" stroke="white" strokeWidth="2.2" strokeLinejoin="round"/>
              <path d="M14 31.5V21h12v10.5M6 16.5c0 2.2 1.6 3.8 3.7 3.8s3.7-1.6 3.7-3.8c0 2.2 1.6 3.8 3.7 3.8s3.7-1.6 3.7-3.8c0 2.2 1.6 3.8 3.7 3.8s3.7-1.6 3.7-3.8c0 2.2 1.6 3.8 3.8 3.8s3.7-1.6 3.7-3.8" stroke="white" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"/>
            </svg>
          </span>
          <span style={{ color: "var(--text-color, #202124)", fontSize: 15, fontWeight: 800, letterSpacing: "-.25px" }}>KEJETIA <span style={{ color: "var(--brand-orange-contrast)" }}>MARKET</span></span>
        </div>
        <h1 style={{ textAlign: "center", marginBottom: 8 }}>Create your Kejetia account</h1>
        <p className="muted" style={{ textAlign: "center", margin: "0 auto 24px", maxWidth: 480 }}>Create a personal account to shop, save favourites, track orders and manage deliveries.</p>
        <div role="separator" aria-label="Express sign-up with Google" style={{ display: "flex", alignItems: "center", gap: 12, margin: "0 0 14px", color: "var(--muted-color, #6b7280)", fontSize: 12, fontWeight: 700, letterSpacing: ".08em", textTransform: "uppercase" }}>
          <span aria-hidden="true" style={{ height: 1, flex: 1, background: "var(--border-color, #e5e7eb)" }} />Express sign-up<span aria-hidden="true" style={{ height: 1, flex: 1, background: "var(--border-color, #e5e7eb)" }} />
        </div>
        <button type="button" onClick={() => void beginGoogleSignup()} disabled={googleBusy} aria-label="Continue sign-up with Google" aria-busy={googleBusy} className="button full" style={{ minHeight: 52, display: "inline-flex", alignItems: "center", justifyContent: "center", gap: 12, background: "#fff", color: "#202124", border: "1px solid #dadce0", borderRadius: 10, fontWeight: 600, fontSize: 15, letterSpacing: ".1px", boxShadow: "0 1px 2px rgba(60,64,67,.08)", textDecoration: "none", marginBottom: 8, cursor: googleBusy ? "wait" : "pointer", opacity: googleBusy ? .75 : 1, transition: "border-color 140ms ease, box-shadow 140ms ease" }}>
          <svg width="20" height="20" viewBox="0 0 48 48" aria-hidden="true" focusable="false"><path fill="#EA4335" d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5z"/><path fill="#4285F4" d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.26 5.48-4.82 7.18l7.73 6C44.36 37.91 46.98 31.8 46.98 24.55z"/><path fill="#FBBC05" d="M10.53 28.59A14.4 14.4 0 0 1 9.75 24c0-1.6.28-3.14.78-4.59l-7.98-6.19A23.9 23.9 0 0 0 0 24c0 3.87.93 7.53 2.56 10.78l7.97-6.19z"/><path fill="#34A853" d="M24 48c6.48 0 11.93-2.13 15.9-5.8l-7.73-6c-2.15 1.45-4.9 2.3-8.17 2.3-6.26 0-11.57-4.22-13.47-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48z"/></svg>
          Continue with Google
        </button>
        <label className="legal-consent" style={{ display: "flex", alignItems: "flex-start", gap: 10, margin: "8px 0 4px", textAlign: "left" }}>
          <input type="checkbox" checked={form.legalConsent} onChange={e => { setForm(current => ({ ...current, legalConsent: e.target.checked })); setGoogleError(""); }} aria-describedby="google-signup-terms-error" />
          <span>I agree to the <Link href="/legal#terms">Terms and Conditions</Link>, Buyer Agreement, and Privacy Policy.</span>
        </label>
        <p id="google-signup-terms-error" role={googleError ? "alert" : "status"} aria-live="polite" style={{ color: googleError ? "#b42318" : "inherit", fontSize: 13, margin: "4px 0 8px", minHeight: googleError ? "auto" : 0 }}>
          {googleError}
        </p>
        <p className="muted" role="status" aria-live="polite" aria-atomic="true" style={{ textAlign: "center", fontSize: 12, margin: "0 0 8px", minHeight: 16 }}>
          {googleBusy ? "Securely connecting to Google…" : ""}
        </p>
        <p className="muted" style={{ textAlign: "center", fontSize: 12, margin: "0 0 22px" }}>Use your Google account for a faster, secure start.</p>
        <div aria-label="Signup progress" style={{ marginBottom: 24 }}>
          <p className="muted" style={{ textAlign: "center", fontWeight: 600 }}>Step {step + 1} of 3</p>
          <ol style={{ display: "grid", gridTemplateColumns: "repeat(3, minmax(0, 1fr))", gap: 8, padding: 0, margin: 0, listStyle: "none" }}>
            {["Personal details", "Account security", "Terms & consent"].map((label, index) => <li key={label} aria-current={step === index ? "step" : undefined} style={{ minWidth: 0, textAlign: "center", padding: "10px 5px", borderRadius: 10, border: step === index ? "2px solid var(--brand-orange-contrast)" : "1px solid var(--brand-orange-tint-border)", background: step === index ? "var(--brand-orange-tint)" : "rgba(255,255,255,.68)", color: "#242424", fontSize: 12, fontWeight: step === index ? 600 : 400, overflowWrap: "anywhere" }}>{index + 1}. {label}</li>)}
          </ol>
        </div>
        <form className="form-stack" onSubmit={event => step < 2 ? continueStep(event) : submit(event)}>
          {step === 0 && <>
          <div className="form-grid">
            <label>First name<input value={form.firstName} onChange={e => setForm(current => ({ ...current, firstName: e.target.value }))} autoComplete="given-name" maxLength={60} required /></label>
            <label>Surname<input value={form.surname} onChange={e => setForm(current => ({ ...current, surname: e.target.value }))} autoComplete="family-name" maxLength={60} required /></label>
          </div>
          <label>Email address<input type="email" value={form.email} onChange={e => updateEmail(e.target.value)} autoComplete="email" inputMode="email" maxLength={254} readOnly={emailVerified} required /></label>
          <section className="contact-verification-panel" aria-label="Email verification">
            <div className="contact-verification-item">
              <strong>{emailVerified ? "Email verified" : "Verify your email (required)"}</strong>
              {!emailVerified && <button type="button" className={`button ${validEmail ? "button-primary" : "button-soft"}`} disabled={otpBusy || !validEmail} onClick={() => void requestCode("email")}>{otpBusy ? "Please wait…" : emailChallengeId ? "Resend email code" : "Send email code"}</button>}
              {emailChallengeId && !emailVerified && <div className="verification-code-row"><input aria-label="Email verification code" inputMode="numeric" autoComplete="one-time-code" pattern="[0-9]{6}" minLength={6} maxLength={6} value={emailCode} onChange={e => setEmailCode(e.target.value.replace(/\D/g, "").slice(0, 6))} placeholder="6-digit code" /><button type="button" className="button button-primary" disabled={otpBusy || emailCode.length !== 6} onClick={() => void verifyCode("email")}>Verify email</button></div>}
            </div>
          </section>
          <label>Ghana mobile number (optional)<input type="tel" value={form.phone} onChange={e => updatePhone(e.target.value)} autoComplete="tel" inputMode="tel" pattern="(0[25][0-9]{8}|[+]233[25][0-9]{8}|233[25][0-9]{8})" maxLength={13} placeholder="0241234567 or +233241234567 (optional)" readOnly={phoneVerified} /><small className="muted">Phone verification is optional; you can skip it now and verify later in account settings.</small></label>
          {form.phone && <section className="contact-verification-panel" aria-label="Optional mobile verification">
            <div className="contact-verification-item">
              <strong>{phoneVerified ? "Mobile number verified" : "Verify Ghana mobile (optional)"}</strong><small className="muted">You can verify this number now or skip and do it later in account settings.</small>
              {!phoneVerified && <button type="button" className={`button ${validPhone && emailVerified ? "button-primary" : "button-soft"}`} disabled={otpBusy || !validPhone || !emailVerified} onClick={() => void requestCode("phone")}>{otpBusy ? "Please wait…" : phoneChallengeId ? "Resend mobile code" : "Send mobile code"}</button>}
              {phoneChallengeId && !phoneVerified && <div className="verification-code-row"><input aria-label="Mobile verification code" inputMode="numeric" autoComplete="one-time-code" pattern="[0-9]{6}" minLength={6} maxLength={6} value={phoneCode} onChange={e => setPhoneCode(e.target.value.replace(/\D/g, "").slice(0, 6))} placeholder="6-digit code" /><button type="button" className="button button-primary" disabled={otpBusy || phoneCode.length !== 6} onClick={() => void verifyCode("phone")}>Verify mobile</button></div>}
            </div>
          </section>}
          <label>Date of birth<input type="date" value={form.dateOfBirth} onChange={e => setForm(current => ({ ...current, dateOfBirth: e.target.value }))} min="1900-01-01" max={maxBirthDate} required /><small className="muted">You must be at least 18. Your date of birth is private and is not shown on your public profile.</small></label>
          </>}
          {step === 1 && <>
          <label>Password<input value={form.password} onChange={e => setForm(current => ({ ...current, password: e.target.value }))} type={showPassword ? "text" : "password"} minLength={8} maxLength={128} autoComplete="new-password" aria-describedby="buyer-password-rules" required /><button type="button" className="button button-soft" style={{ alignSelf: "flex-start", display: "inline-flex", alignItems: "center", gap: 6 }} aria-label={showPassword ? "Hide password" : "Show password"} onClick={() => setShowPassword(v => !v)}>{showPassword ? <EyeOff size={16}/> : <Eye size={16}/>} {showPassword ? "Hide password" : "Show password"}</button>
            <div id="buyer-password-rules" className="password-requirements"><strong>Password requirements</strong><ul style={{ listStyle: "none", padding: 0, margin: "10px 0 0", display: "grid", gap: 8 }}>{passwordRules.map(rule => <li key={rule.label} style={{ display: "flex", alignItems: "center", gap: 8, color: rule.met ? "#16803d" : "var(--text-color, #4b5563)" }}>{rule.met ? <CheckCircle2 size={17}/> : <Circle size={17}/>}<span>{rule.label}</span></li>)}</ul></div>
          </label>
          <label>Confirm password<input value={form.confirmPassword} onChange={e => setForm(current => ({ ...current, confirmPassword: e.target.value }))} type={showConfirmPassword ? "text" : "password"} minLength={8} maxLength={128} autoComplete="new-password" required /><button type="button" className="button button-soft" style={{ alignSelf: "flex-start", display: "inline-flex", alignItems: "center", gap: 6 }} aria-label={showConfirmPassword ? "Hide confirmation password" : "Show confirmation password"} onClick={() => setShowConfirmPassword(v => !v)}>{showConfirmPassword ? <EyeOff size={16}/> : <Eye size={16}/>} {showConfirmPassword ? "Hide password" : "Show password"}</button></label>
          </>}
          {step === 2 && <section className="legal-consent-panel" aria-labelledby="buyer-legal-heading">
            <h2 id="buyer-legal-heading">Terms and privacy</h2>
            <p>Review the policies that apply to your personal shopping account.</p>
            <ul className="legal-document-links"><li><Link href="/legal#terms">Terms and Conditions</Link></li><li><Link href="/legal#buyer-agreement">Buyer Agreement</Link></li><li><Link href="/legal#privacy">Privacy Policy</Link></li><li><Link href="/legal#refunds">Refunds and Returns</Link></li></ul>
            <p className="muted">Your consent selection is shown beside the Google sign-up option above.</p>
          </section>}
          {step > 0 && <button type="button" className="button button-soft full" disabled={busy} onClick={() => { setStep(current => current - 1); setMessage(""); setError(false); }}>Back</button>}
          <button className="button button-primary full" type="submit" disabled={busy || (step === 2 && (!form.legalConsent || !emailVerified))}>{busy ? "Creating your account…" : step === 0 ? "Continue to account security" : step === 1 ? "Continue to terms" : "Create account"}</button>
          {message && <div className={`form-message ${error ? "form-error" : ""}`} role={error ? "alert" : "status"}>{message}</div>}
          <p className="muted" style={{ textAlign: "center", margin: 0 }}>Already have an account? <Link href="/account" style={{ color: "var(--brand-orange-contrast)", fontWeight: 600 }}>Sign in</Link></p>
        </form>
      </section>
      <section className="buyer-signup-promo" aria-label="Vendor registration"><p className="buyer-signup-promo-title">Want to sell on Kejetia?</p><Link className="vendor-registration-cta" href="/seller/onboarding"><Store size={21} strokeWidth={2.4} /><span>Register as a vendor</span><ChevronRight size={19} strokeWidth={2.5} /></Link></section>
      <p className="registration-footer"><ShieldCheck size={19} aria-hidden="true" /><span>Your personal details are handled securely. Vendor approval is a separate process.</span></p>
    </div>
  </main>;
}
