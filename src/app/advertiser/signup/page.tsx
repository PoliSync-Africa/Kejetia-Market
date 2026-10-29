"use client";

import { FormEvent, useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ArrowLeft, Building2, CheckCircle2, Eye, EyeOff, LockKeyhole, Megaphone, ShieldCheck } from "lucide-react";

const categories = [
  "Retail / Consumer brand", "Wholesale", "Manufacturing", "Food & beverage",
  "Fashion & beauty", "Electronics & technology", "Home & lifestyle",
  "Financial services", "Education", "Healthcare", "Travel & hospitality",
  "Professional services", "Other"
];

export default function AdvertiserSignupPage() {
  const router = useRouter();
  const [form, setForm] = useState({
    firstName: "", surname: "", businessName: "", email: "", phone: "",
    country: "Ghana", category: "Retail / Consumer brand", website: "",
    registrationNumber: "", password: "", confirmPassword: "", legalConsent: false
  });
  const [showPassword, setShowPassword] = useState(false);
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
      setForm(current => ({ ...current, firstName: user.firstName || current.firstName, surname: user.surname || current.surname, email: user.email || current.email, phone: user.phone || current.phone }));
      const applicationsResponse = await fetch("/api/advertising/applications", { cache: "no-store" }).catch(() => null);
      if (applicationsResponse?.ok) {
        const payload = await applicationsResponse.json().catch(() => ({}));
        if (Array.isArray(payload.items) && payload.items.some((item: {status?:string}) => item.status === "pending" || item.status === "approved")) router.replace("/advertise");
      }
    }).catch(() => {});
  }, []);

  function update<K extends keyof typeof form>(key: K, value: (typeof form)[K]) {
    setForm(current => ({ ...current, [key]: value }));
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError("");
    setMessage("");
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
          firstName: form.firstName, surname: form.surname, businessName: form.businessName,
          email: form.email, phone: form.phone, country: form.country, category: form.category,
          website: form.website, registrationNumber: form.registrationNumber,
          password: form.password, legalConsent: form.legalConsent, legalVersion: "2026-10-29"
        })
      });
      const data = await response.json().catch(() => ({}));
      if (!response.ok) {
        setError(data.error || "We could not create your company account. Please review your details and try again.");
        return;
      }
      setMessage(data.message || "Company account created. Opening your advertising dashboard…");
      router.replace(data.redirectTo || "/advertise");
      router.refresh();
    } catch {
      setError("Connection failed. Check your internet connection and try again.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <main className="app-page">
      <div className="app-shell" style={{ maxWidth: 1120 }}>
        <Link className="back-link" href="/"><ArrowLeft size={16} /> Back to Kejetia Market Online Shopping Mall</Link>
        <div className="account-layout" style={{ alignItems: "start", gap: 28 }}>
          <section className="account-intro" style={{ position: "sticky", top: 24 }}>
            <span className="section-kicker">KEJETIA MARKET ONLINE SHOPPING MALL · BUSINESS ADVERTISING</span>
            <h1>Grow your business with the right audience.</h1>
            <p>Create a business profile for your company, pay for campaigns before or during review and manage campaign status and performance from one professional dashboard.</p>
            <div className="account-benefits">
              <span><Building2 size={18} /> One account for your company</span>
              <span><Megaphone size={18} /> Build and submit one campaign at a time</span>
              <span><ShieldCheck size={18} /> Review and publication controls</span>
              <span><LockKeyhole size={18} /> Secure sign-in and password protection</span>
            </div>
            <div className="dashboard-card" style={{ marginTop: 24, padding: 20 }}>
              <h3 style={{ marginTop: 0 }}>What happens next?</h3>
              <p className="muted-copy">1. Create your account and company profile.</p>
              <p className="muted-copy">2. Submit campaign details and creative.</p>
              <p className="muted-copy">3. Pay the displayed campaign price using secure checkout, even while review is pending.</p>
              <p className="muted-copy">4. After the payment provider confirms payment and automated eligibility checks pass, the campaign launches immediately or is scheduled for its chosen start time. Later moderation may pause or remove policy-breaking ads.</p>
            </div>
          </section>

          <section className="account-card" style={{ minWidth: 0 }}>
            <div className="signed-in-badge"><CheckCircle2 size={15} /> BUSINESS ACCOUNT</div>
            <h2 style={{ marginTop: 12 }}>Create your company account</h2>
            <p className="muted-copy">Fields marked * are required. {signedInUser ? "Your business profile will be linked to your existing Kejetia Market login." : "Your business email and password will be your login credentials."}</p>
            {signedInUser && <div className="form-message" role="status">Signed in as {signedInUser.email || [signedInUser.firstName, signedInUser.surname].filter(Boolean).join(" ")}. Your existing login will manage this business profile; you do not need to create another password.</div>}
            {error && <div className="form-message form-error" role="alert">{error}</div>}
            {message && <div className="form-message" role="status">{message}</div>}
            <form className="form-stack" onSubmit={submit}>
              <h3 className="form-section-title">Contact person</h3>
              <div className="form-grid">
                <label className="field-label">First name *<input value={form.firstName} onChange={e => update("firstName", e.target.value)} autoComplete="given-name" maxLength={60} required disabled={busy} /></label>
                <label className="field-label">Surname *<input value={form.surname} onChange={e => update("surname", e.target.value)} autoComplete="family-name" maxLength={60} required disabled={busy} /></label>
              </div>

              <h3 className="form-section-title">Company details</h3>
              <label className="field-label">Registered or trading business name *<input value={form.businessName} onChange={e => update("businessName", e.target.value)} autoComplete="organization" maxLength={160} required disabled={busy} /></label>
              <div className="form-grid">
                <label className="field-label">{signedInUser ? "Business email *" : "Business email / login username *"}<input type="email" value={form.email} onChange={e => update("email", e.target.value)} autoComplete="email" maxLength={254} required disabled={busy} /></label>
                <label className="field-label">Contact phone *<input type="tel" value={form.phone} onChange={e => update("phone", e.target.value)} autoComplete="tel" placeholder="+233 24 000 0000" maxLength={30} required disabled={busy} /></label>
              </div>
              <div className="form-grid">
                <label className="field-label">Country *<select value={form.country} onChange={e => update("country", e.target.value)} required disabled={busy}><option>Ghana</option><option>Nigeria</option><option>Kenya</option><option>South Africa</option><option>Uganda</option><option>Tanzania</option><option>United States</option><option>United Kingdom</option><option>Canada</option><option>India</option><option>Other</option></select></label>
                <label className="field-label">Business category *<select value={form.category} onChange={e => update("category", e.target.value)} required disabled={busy}>{categories.map(category => <option key={category}>{category}</option>)}</select></label>
              </div>
              <div className="form-grid">
                <label className="field-label">Business website <span className="muted-copy">(optional)</span><input type="url" value={form.website} onChange={e => update("website", e.target.value)} placeholder="https://example.com" autoComplete="url" maxLength={500} disabled={busy} /></label>
                <label className="field-label">Business registration number <span className="muted-copy">(optional)</span><input value={form.registrationNumber} onChange={e => update("registrationNumber", e.target.value)} maxLength={120} disabled={busy} /></label>
              </div>

              {!signedInUser && <><h3 className="form-section-title">Secure your account</h3>
              <label className="field-label">Password *<div style={{ display: "flex", gap: 8, alignItems: "center" }}><input style={{ flex: 1, minWidth: 0 }} type={showPassword ? "text" : "password"} value={form.password} onChange={e => update("password", e.target.value)} autoComplete="new-password" minLength={8} maxLength={128} required disabled={busy} aria-describedby="advertiser-password-help" /><button type="button" className="button button-soft" aria-label={showPassword ? "Hide password" : "Show password"} onClick={() => setShowPassword(value => !value)} disabled={busy}>{showPassword ? <EyeOff size={18} /> : <Eye size={18} />}</button></div><small id="advertiser-password-help" className="muted-copy">Use 8–128 characters. Choose a unique password you do not use on other websites.</small></label>
              <label className="field-label">Confirm password *<input type={showPassword ? "text" : "password"} value={form.confirmPassword} onChange={e => update("confirmPassword", e.target.value)} autoComplete="new-password" minLength={8} maxLength={128} required disabled={busy} /></label></>}

              <label style={{ display: "flex", gap: 10, alignItems: "flex-start", lineHeight: 1.5 }}>
                <input type="checkbox" checked={form.legalConsent} onChange={e => update("legalConsent", e.target.checked)} required disabled={busy} style={{ marginTop: 5, flexShrink: 0 }} />
                <span>I confirm that I am authorised to register this company and have read and agree to the advertising-related documents for Kejetia Market Online Shopping Mall (policy version 29 October 2026): <Link href="/advertiser-legal#terms" target="_blank" rel="noopener noreferrer">Company Advertising Terms and Conditions</Link>, <Link href="/advertiser-legal#privacy" target="_blank" rel="noopener noreferrer">Advertiser Privacy Policy</Link>, <Link href="/advertiser-legal#agreement" target="_blank" rel="noopener noreferrer">Company Advertiser Agreement</Link>, <Link href="/advertiser-legal#advertising" target="_blank" rel="noopener noreferrer">Advertising and Promotions Policy</Link>, <Link href="/advertiser-legal#refunds" target="_blank" rel="noopener noreferrer">Advertising Refunds, Cancellations and Billing Disputes</Link>, <Link href="/advertiser-legal#security" target="_blank" rel="noopener noreferrer">Advertiser Account and Campaign Security Policy</Link>, <Link href="/advertiser-legal#delivery" target="_blank" rel="noopener noreferrer">Advertising Delivery, Placement and Reporting Policy</Link>, <Link href="/advertiser-legal#cookies" target="_blank" rel="noopener noreferrer">Cookie Policy and Preferences</Link>, and <Link href="/advertiser-legal#complaints" target="_blank" rel="noopener noreferrer">Advertiser Support, Complaints and Enforcement Policy</Link>. These documents apply to company advertising and do not make me a marketplace seller. I understand that payment may be collected before campaign review, and verified payment plus automated eligibility checks can launch or schedule the campaign without an extra manual activation delay. *</span>
              </label>
              <button className="button button-primary" type="submit" disabled={busy} style={{ width: "100%", justifyContent: "center" }}>{busy ? "Creating secure account…" : "Create company account"}</button>
              <p className="muted-copy" style={{ textAlign: "center" }}>Already registered? <Link href="/account">Sign in to your account</Link> and return here to attach your business profile.</p>
              <p className="muted-copy">Creating an account does not itself verify the company. Campaign payment may be completed while review is pending. Once the payment provider confirms the exact amount and currency and automated checks pass, the campaign launches immediately if its start time has arrived or is scheduled for that time. This avoids an additional manual activation delay, but does not prevent later moderation, legal restrictions, or a pause/removal if the company or campaign fails applicable checks.</p>
            </form>
          </section>
        </div>
      </div>
    </main>
  );
}
