"use client";

import "../../seller-registration-responsive.css";
import { FormEvent, useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { formatGhanaMobileInput, normalizeGhanaMobilePhone } from "@/lib/ghana-mobile";
import { ArrowLeft, CheckCircle2, Eye, EyeOff } from "lucide-react";

const categories = [
  "Retail / Consumer brand", "Wholesale", "Manufacturing", "Food & beverage",
  "Fashion & beauty", "Electronics & technology", "Home & lifestyle",
  "Financial services", "Education", "Healthcare", "Travel & hospitality",
  "Professional services", "Other"
];

function formatGhanaLocalPhone(value: string) {
  const normalized = normalizeGhanaMobilePhone(value);
  return normalized || formatGhanaMobileInput(value);
}

function isValidGhanaMobile(value: string) {
  return normalizeGhanaMobilePhone(value) !== null;
}

export default function AdvertiserSignupPage() {
  const router = useRouter();
  const [form, setForm] = useState({
    firstName: "", surname: "", dateOfBirth: "", businessName: "", email: "", phone: "",
    country: "Ghana", category: "Retail / Consumer brand", website: "",
    registrationNumber: "", password: "", confirmPassword: "", legalConsent: false
  });
  const [showPassword, setShowPassword] = useState(false);
  const [step, setStep] = useState(0);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");
  const [signedInUser, setSignedInUser] = useState<{firstName?:string;surname?:string;email?:string;phone?:string}|null>(null);

  useEffect(() => {
    fetch("/api/auth/me", { cache: "no-store" }).then(async response => {
      if (!response.ok) return null;
      const payload = await response.json();
      return payload.user || null;
    }).then(async user => {
      if (!user) return;
      setSignedInUser(user);
      setForm(current => ({ ...current, firstName: user.firstName || current.firstName, surname: user.surname || current.surname, email: user.email || current.email, phone: formatGhanaLocalPhone(user.phone || current.phone) }));
      const applicationsResponse = await fetch("/api/advertising/applications", { cache: "no-store" }).catch(() => null);
      if (applicationsResponse?.ok) {
        const payload = await applicationsResponse.json().catch(() => ({}));
        if (Array.isArray(payload.items) && payload.items.some((item: {status?:string}) => item.status === "pending" || item.status === "approved")) router.replace("/advertise");
      }
    }).catch(() => {});
  }, [router]);

  function update<K extends keyof typeof form>(key: K, value: (typeof form)[K]) {
    setForm(current => ({ ...current, [key]: value }));
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError("");
    setMessage("");
    if (!isValidGhanaMobile(form.phone)) {
      setError("Enter a phone number in the exact format +233xxxxxxxxx.");
      return;
    }
    if (!signedInUser && form.password !== form.confirmPassword) {
      setError("Passwords do not match.");
      return;
    }
    setBusy(true);
    try {
      const response = await fetch("/api/advertiser/signup", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          firstName: form.firstName, surname: form.surname, dateOfBirth: form.dateOfBirth, businessName: form.businessName,
          email: form.email, phone: form.phone, country: form.country, category: form.category,
          website: form.website, registrationNumber: form.registrationNumber,
          password: form.password, legalConsent: form.legalConsent, legalVersion: "2026-10-29"
        })
      });
      const data = await response.json().catch(() => ({}));
      if (!response.ok) {
        setError(data.error || "We could not create your Business Account. Please review your details and try again.");
        return;
      }
      if (data.requiresEmailVerification === true) {
        router.replace(`/verify-email?email=${encodeURIComponent(data.email || form.email)}`);
        return;
      }
      setMessage(data.message || "Business Account created. Opening your advertising dashboard…");
      router.replace(data.redirectTo || "/advertise");
      router.refresh();
    } catch {
      setError("Connection failed. Check your internet connection and try again.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <main className="app-page account-auth-wallpaper seller-registration-wallpaper">
      <div className="app-shell" style={{ maxWidth: 1120 }}>
        <Link className="back-link" href="/"><ArrowLeft size={16} /> Back to Kejetia Market Online Shopping Mall</Link>
        <div className="account-layout advertiser-signup-layout" style={{ display: "block", maxWidth: 760, margin: "0 auto" }}>
          <section className="account-card advertiser-signup-card" style={{ minWidth: 0 }}>
            <div className="kejetia-auth-brand" style={{ display: "flex", alignItems: "center", justifyContent: "center", gap: 10, margin: "0 auto 22px", width: "fit-content", maxWidth: "100%" }}>
  <span aria-hidden="true" style={{ display: "grid", placeItems: "center", width: 42, height: 42, flex: "0 0 42px", border: "1px solid #F07816", borderRadius: 12, background: "#fff", boxShadow: "0 3px 10px rgba(240,120,22,.12)" }}>
    <img src="/favicon-32x32.png" width="30" height="30" alt="" aria-hidden="true" style={{ display: "block", width: 30, height: 30, objectFit: "contain" }} />
  </span>
  <span style={{ color: "#252525", fontSize: 14, fontWeight: 800, lineHeight: 1.2, letterSpacing: ".01em" }}>KEJETIA <span style={{ color: "#D95F00" }}>ONLINE MALL</span></span>
</div>
            <div className="signed-in-badge"><CheckCircle2 size={15} /> Business Account</div>
            <h2 style={{ marginTop: 12 }}>Create your Business Account</h2>
            <p className="muted-copy">Fields marked * are required. {signedInUser ? "Your business profile will be linked to your existing Kejetia Market Online Shopping Mall login." : "Your business email and password will be your login credentials."}</p>
            {signedInUser && <div className="form-message" role="status">Signed in as {signedInUser.email || [signedInUser.firstName, signedInUser.surname].filter(Boolean).join(" ")}. Your existing login will manage this business profile; you do not need to create another password.</div>}
            {error && <div className="form-message form-error" role="alert">{error}</div>}
            {message && <div className="form-message" role="status">{message}</div>}
            <form className="form-stack" onSubmit={submit}>
              <nav className="advertiser-stepper" aria-label="Business registration progress">
                {["Contact", "Business", "Security & consent"].map((label, index) => (
                  <div key={label} className={index === step ? "advertiser-step is-current" : index < step ? "advertiser-step is-complete" : "advertiser-step"}>
                    <span aria-hidden="true">{index < step ? "✓" : index + 1}</span><small>{label}</small>
                  </div>
                ))}
              </nav>
              {step === 0 && <section className="advertiser-form-step" aria-label="Contact details">
              <h3 className="form-section-title">Contact person</h3>
              <div className="form-grid">
                <label className="field-label">First name *<input value={form.firstName} onChange={e => update("firstName", e.target.value)} autoComplete="given-name" maxLength={60} required disabled={busy} /></label>
                <label className="field-label">Surname *<input value={form.surname} onChange={e => update("surname", e.target.value)} autoComplete="family-name" maxLength={60} required disabled={busy} /></label>
              </div>
              {!signedInUser && <label className="field-label">Date of birth *<input type="date" value={form.dateOfBirth} onChange={e => update("dateOfBirth", e.target.value)} autoComplete="bday" required disabled={busy} max={new Date().toISOString().slice(0, 10)} /><small className="muted-copy">Advertiser account holders must be at least 18 years old.</small></label>}

              </section>}
              {step === 1 && <section className="advertiser-form-step" aria-label="Business details">
              <h3 className="form-section-title">Business details</h3>
              <label className="field-label">Registered or trading business name *<input value={form.businessName} onChange={e => update("businessName", e.target.value)} autoComplete="organization" maxLength={160} required disabled={busy} /></label>
              <div className="form-grid">
                <label className="field-label">{signedInUser ? "Business email *" : "Business email / login username *"}<input type="email" value={form.email} onChange={e => update("email", e.target.value)} autoComplete="email" maxLength={254} required disabled={busy} /></label>
                <label className="field-label">Contact phone *<input type="tel" value={form.phone} onChange={e => update("phone", formatGhanaMobileInput(e.target.value))} autoComplete="tel" inputMode="tel" pattern="[+]233[0-9]{9}" minLength={13} maxLength={13} placeholder="+233241234567" aria-describedby="advertiser-phone-help" required disabled={busy} /><small id="advertiser-phone-help" className="muted-copy">Enter a phone number in the exact format +233xxxxxxxxx.</small></label>
              </div>
              <div className="form-grid">
                <label className="field-label">Country *<select value={form.country} onChange={e => update("country", e.target.value)} required disabled={busy}><option>Ghana</option><option>Nigeria</option><option>Kenya</option><option>South Africa</option><option>Uganda</option><option>Tanzania</option><option>United States</option><option>United Kingdom</option><option>Canada</option><option>India</option><option>Other</option></select></label>
                <label className="field-label">Business category *<select value={form.category} onChange={e => update("category", e.target.value)} required disabled={busy}>{categories.map(category => <option key={category}>{category}</option>)}</select></label>
              </div>
              <div className="form-grid">
                <label className="field-label">Business website <span className="muted-copy">(optional)</span><input type="url" value={form.website} onChange={e => update("website", e.target.value)} placeholder="https://example.com" autoComplete="url" maxLength={500} disabled={busy} /></label>
                <label className="field-label">Business registration number <span className="muted-copy">(optional)</span><input value={form.registrationNumber} onChange={e => update("registrationNumber", e.target.value)} maxLength={120} disabled={busy} /></label>
              </div>

              </section>}
              {step === 2 && <section className="advertiser-form-step" aria-label="Account security and consent">
              {!signedInUser && <><h3 className="form-section-title">Secure your account</h3>
              <label className="field-label">Password *<div style={{ display: "flex", gap: 8, alignItems: "center" }}><input style={{ flex: 1, minWidth: 0 }} type={showPassword ? "text" : "password"} value={form.password} onChange={e => update("password", e.target.value)} autoComplete="new-password" minLength={8} maxLength={128} required disabled={busy} aria-describedby="advertiser-password-help" /><button type="button" className="button button-soft" aria-label={showPassword ? "Hide password" : "Show password"} onClick={() => setShowPassword(value => !value)} disabled={busy}>{showPassword ? <EyeOff size={18} /> : <Eye size={18} />}</button></div><small id="advertiser-password-help" className="muted-copy">Use 8–128 characters. Choose a unique password you do not use on other websites.</small></label>
              <label className="field-label">Confirm password *<input type={showPassword ? "text" : "password"} value={form.confirmPassword} onChange={e => update("confirmPassword", e.target.value)} autoComplete="new-password" minLength={8} maxLength={128} required disabled={busy} /></label></>}

              <div className="advertiser-legal-consent">
                <label className="advertiser-consent-check">
                  <input type="checkbox" checked={form.legalConsent} onChange={e => update("legalConsent", e.target.checked)} required disabled={busy} />
                  <span>I confirm that I am authorised to register this company and agree to the advertising policies below. *</span>
                </label>
                <div className="advertiser-policy-links" aria-label="Advertising policies">
                  <Link href="/advertiser-legal#terms" target="_blank" rel="noopener noreferrer">Business Advertising Terms</Link>
                  <Link href="/advertiser-legal#privacy" target="_blank" rel="noopener noreferrer">Privacy Policy</Link>
                  <Link href="/advertiser-legal#agreement" target="_blank" rel="noopener noreferrer">Advertiser Agreement</Link>
                  <Link href="/advertiser-legal#advertising" target="_blank" rel="noopener noreferrer">Advertising Policy</Link>
                  <Link href="/advertiser-legal#refunds" target="_blank" rel="noopener noreferrer">Refunds and Billing</Link>
                  <Link href="/advertiser-legal#security" target="_blank" rel="noopener noreferrer">Security Policy</Link>
                  <Link href="/advertiser-legal#delivery" target="_blank" rel="noopener noreferrer">Delivery and Reporting</Link>
                  <Link href="/advertiser-legal#cookies" target="_blank" rel="noopener noreferrer">Cookie Policy</Link>
                  <Link href="/advertiser-legal#complaints" target="_blank" rel="noopener noreferrer">Support and Complaints</Link>
                </div>
                <p className="advertiser-consent-note">Version 29 October 2026. These policies apply to advertising only and do not make this company a marketplace seller.</p>
              </div>
              <p className="muted-copy">Creating an account does not itself verify the company. Campaign payment may be completed while review is pending. Once the payment provider confirms the exact amount and currency and automated checks pass, the campaign launches immediately if its start time has arrived or is scheduled for that time. This avoids an additional manual activation delay, but does not prevent later moderation, legal restrictions, or a pause/removal if the company or campaign fails applicable checks.</p>
              </section>}
              <div className="advertiser-step-actions">
                {step > 0 && <button type="button" className="button button-soft" disabled={busy} onClick={() => setStep(current => Math.max(0, current - 1))}>Back</button>}
                {step < 2
                  ? <button type="button" className="button button-primary" disabled={busy} onClick={event => { const currentForm = event.currentTarget.form; if (currentForm && !currentForm.reportValidity()) return; setStep(current => Math.min(2, current + 1)); }}>Continue</button>
                  : <button className="button button-primary" type="submit" disabled={busy} style={{ width: "100%", justifyContent: "center" }}>{busy ? "Creating secure account…" : "Create Business Account"}</button>}
              </div>
              <p className="muted-copy" style={{ textAlign: "center" }}>Already registered? <Link href="/account">Sign in to your account</Link> and return here to attach your business profile. <Link href="/forgot-password">Forgot password?</Link></p>
            </form>
          </section>
        </div>
      </div>
      <style jsx>{`
        .advertiser-signup-layout{width:100%;min-width:0}
        .advertiser-signup-card{width:100%;max-width:560px;min-width:0;box-sizing:border-box;overflow:hidden}
        .advertiser-stepper{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:8px;margin:4px 0 10px}
        .advertiser-step{display:flex;min-width:0;align-items:center;gap:8px;color:#69615b}
        .advertiser-step>span{display:grid;place-items:center;flex:0 0 30px;width:30px;height:30px;border:1px solid #d9d2ca;border-radius:50%;font-size:13px;font-weight:800;background:#fff}
        .advertiser-step small{font-size:12px;line-height:1.3;overflow-wrap:anywhere}
        .advertiser-step.is-current{color:var(--brand-orange-contrast);font-weight:800}
        .advertiser-step.is-current>span,.advertiser-step.is-complete>span{background:var(--brand-orange-contrast);border-color:var(--brand-orange-contrast);color:#fff}
        .advertiser-form-step{display:flex;flex-direction:column;gap:14px;min-width:0}
        .advertiser-step-actions{display:flex;justify-content:space-between;gap:12px}
        .advertiser-step-actions .button{min-width:120px;justify-content:center}
        .advertiser-signup-card a{text-underline-offset:2px}
        .advertiser-legal-consent{width:100%;max-width:100%;min-width:0;box-sizing:border-box;border:1px solid #e7e2d8;border-radius:14px;background:#fbfaf7;padding:16px;margin:4px 0;overflow-wrap:anywhere}
        .advertiser-consent-check{display:flex;align-items:flex-start;gap:10px;font-size:14px;line-height:1.5;color:#273128}
        .advertiser-consent-check input{margin:3px 0 0;flex:0 0 17px;width:17px;height:17px;accent-color:var(--brand-orange-contrast)}
        .advertiser-policy-links{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:8px 12px;margin:14px 0 0 27px}
        .advertiser-policy-links a{display:block;min-width:0;max-width:100%;box-sizing:border-box;border:1px solid #e8e1d7;background:#fff;border-radius:9px;padding:9px 10px;color:var(--brand-orange-contrast);font-size:13px;font-weight:600;line-height:1.35;text-decoration:none;overflow-wrap:anywhere}
        .advertiser-policy-links a:hover,.advertiser-policy-links a:focus-visible{border-color:var(--brand-orange);background:var(--brand-orange-tint);text-decoration:underline;outline:none}
        .advertiser-consent-note{font-size:12px;line-height:1.5;color:#70766f;margin:12px 0 0 27px}
        @media(max-width:640px){.advertiser-signup-card{padding:20px 16px!important}.advertiser-signup-card h2{font-size:24px;line-height:1.2}.advertiser-signup-card .form-grid{grid-template-columns:minmax(0,1fr)}.advertiser-signup-card .form-stack{gap:14px}.advertiser-policy-links{grid-template-columns:minmax(0,1fr);margin-left:0}.advertiser-consent-note{margin-left:0}.advertiser-legal-consent{padding:12px}.advertiser-stepper{gap:5px}.advertiser-step{flex-direction:column;align-items:center;text-align:center;gap:5px}.advertiser-step small{font-size:11px}.advertiser-step-actions{flex-direction:column-reverse}.advertiser-step-actions .button{width:100%}}
      `}</style>
    </main>
  );
}
