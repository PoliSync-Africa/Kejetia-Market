"use client";

import { FormEvent, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import "../../seller-registration-responsive.css";
import { ArrowLeft, CheckCircle2, Store, UserRound } from "lucide-react";
import { formatGhanaMobileInput } from "@/lib/ghana-mobile";

const GHANA_REGIONS = [
  "Ahafo", "Ashanti", "Bono", "Bono East", "Central", "Eastern",
  "Greater Accra", "North East", "Northern", "Oti", "Savannah",
  "Upper East", "Upper West", "Volta", "Western", "Western North",
];

type SellingMode = "personal" | "shop";

export default function SellerOnboardingPage() {
  const router = useRouter();
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [mode, setMode] = useState<SellingMode>("personal");
  const [shopName, setShopName] = useState("");
  const [description, setDescription] = useState("");
  const [shopPhone, setShopPhone] = useState("");
  const [shopWhatsapp, setShopWhatsapp] = useState("");
  const [whatsappSameAsPhone, setWhatsappSameAsPhone] = useState(false);
  const [region, setRegion] = useState("");
  const [town, setTown] = useState("");
  const [sellerStatus, setSellerStatus] = useState("not_applied");
  const [message, setMessage] = useState("");
  const [isError, setIsError] = useState(false);

  useEffect(() => {
    if (new URLSearchParams(window.location.search).get("mode") === "shop") setMode("shop");
    let active = true;
    async function load() {
      try {
        const response = await fetch("/api/seller/onboard", { cache: "no-store" });
        const data = await response.json().catch(() => ({}));
        if (!active) return;
        if (!response.ok) throw new Error(data.error || "Unable to load your account.");
        const status = String(data.status || "not_applied");
        setSellerStatus(status);
        setShopName(typeof data.storeName === "string" ? data.storeName : "");
        setDescription(typeof data.description === "string" ? data.description : "");
        setShopPhone(typeof data.shopPhone === "string" ? data.shopPhone : "");
        setShopWhatsapp(typeof data.shopWhatsapp === "string" ? data.shopWhatsapp : "");
        setWhatsappSameAsPhone(data.whatsappSameAsPhone === true);
        setRegion(typeof data.shopRegion === "string" ? data.shopRegion : "");
        setTown(typeof data.shopTown === "string" ? data.shopTown : "");
        if (status === "approved" && data.publishStoreName === true && typeof data.storeName === "string" && data.storeName.trim()) {
          router.replace("/seller");
          return;
        }
      } catch (error) {
        if (active) {
          setIsError(true);
          setMessage(error instanceof Error ? error.message : "Unable to load your account.");
        }
      } finally {
        if (active) setLoading(false);
      }
    }
    void load();
    return () => { active = false; };
  }, [router]);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (mode === "shop" && shopName.trim().length < 2) {
      setIsError(true);
      setMessage("Enter a shop name, or choose Post without a shop.");
      return;
    }
    setOtpBusy(true);
    setEmailOtpMessage("");
    try {
      const response = await fetch("/api/seller/email-verification/verify", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "same-origin",
        cache: "no-store",
        body: JSON.stringify({ challengeId: emailChallengeId, email: form.email.trim().toLowerCase(), code: emailCode.trim() }),
      });
      const data = await response.json().catch(() => ({}));
      if (!response.ok || data.verified !== true || typeof data.verificationToken !== "string") {
        setEmailOtpMessage(data.error || "The email verification code could not be verified.");
        return;
      }
      setEmailVerificationToken(data.verificationToken);
      setEmailOtpMessage("Email address verified. It is now locked and cannot be changed.");
    } catch {
      setEmailOtpMessage("We could not verify the email code. Check your connection and try again.");
    } finally {
      setOtpBusy(false);
    }
  }

  function renderEmailVerificationControls(heading: string, description: string, verifiedMessage: string) {
    return (
      <div className="seller-email-verification">
        <div><h3>{heading}</h3><p className="muted">{description}</p></div>
        <button type="button" className="button button-soft" onClick={() => void requestEmailCode()} disabled={otpBusy || !form.email || Boolean(emailVerificationToken)}>{otpBusy ? "Sending…" : emailVerificationToken ? "Email verified" : emailChallengeId ? "Resend email code" : "Send email verification code"}</button>
        {emailChallengeId && !emailVerificationToken && <div className="form-grid">
          <label className="field-label">Email verification code
            <input value={emailCode} onChange={(event) => setEmailCode(event.target.value.replace(/\D/g, "").slice(0, 6))} inputMode="numeric" autoComplete="one-time-code" pattern="[0-9]{6}" maxLength={6} placeholder="000000" required />
          </label>
          <div className="seller-code-actions"><button type="button" className="button button-primary" onClick={() => void verifyEmailCode()} disabled={otpBusy}>{otpBusy ? "Checking…" : "Verify email"}</button></div>
        </div>}
        {emailOtpMessage && <p className={emailVerificationToken ? "form-message is-success" : "form-message"} role="status" aria-live="polite">{emailOtpMessage}</p>}
        {emailVerificationToken && <p className="seller-verified-line"><Check size={16} /> {verifiedMessage}</p>}
      </div>
    );
  }

  function validateStep() {
    setMessage("");
    if (!formRef.current?.reportValidity()) return false;
    if (step === 0) {
      if (!isAdultDate(form.dateOfBirth)) {
        setMessage("Only applicants aged 21 or older are eligible to register as vendors. Enter a valid date of birth.");
        return false;
      }
    }
    if (step === 1) {
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(form.email.trim())) {
        setEmailOtpMessage("Enter a valid email address.");
        setMessage("A valid email address is required.");
        return false;
      }
      if (!emailChallengeId || !emailVerificationToken) {
        setEmailOtpMessage("Verify your email address before continuing.");
        setMessage("Email verification is required for vendor registration.");
        return false;
      }
      if (!normalizeGhanaMobile(form.phone)) {
        setMessage("Enter a valid Ghana mobile number.");
        setMessage("Check the mobile number before continuing.");
        return false;
      }
    }
    if (step === 2) {
      if (!form.whatsappSameAsPhone && form.whatsappPhone.trim() && !normalizeGhanaMobile(form.whatsappPhone)) {
        setMessage("Enter a valid WhatsApp number in the format +233xxxxxxxxx, leave it blank to offer calls only, or use your phone number for both.");
        return false;
      }
      if (!form.referralSource) {
        setMessage("Please tell us where you heard about Kejetia Online Mall.");
        return false;
      }
      if (form.referralSource === "other" && !form.referralOther.trim()) {
        setMessage("Tell us briefly where you heard about Kejetia Online Mall.");
        return false;
      }
      if (!isExistingAccount && !passwordValid) {
        setMessage("Complete all five password requirements before continuing.");
        return false;
      }
      if (!isExistingAccount && password !== confirmPassword) {
        setMessage("Your passwords do not match.");
        return false;
      }
    }
    if (step === 3) {
      if (verifyIdentityNow && !/^GHA-[0-9]{9}-[0-9]$/.test(form.ghanaCardNumber.trim().toUpperCase())) {
        setMessage("Enter a valid Ghana Card number to request identity verification, or choose to verify later.");
        return false;
      }
      if (verifyIdentityNow && (
        (!files.cardFront && !(isExistingAccount && existingIdentityDocuments.cardFront)) ||
        (!files.cardBack && !(isExistingAccount && existingIdentityDocuments.cardBack)) ||
        (!files.passportPhoto && !(isExistingAccount && existingIdentityDocuments.passportPhoto))
      )) {
        setMessage("Upload any missing Ghana Card images and passport-size photo, or choose to verify later.");
        return false;
      }
      if (form.ownershipType === "company" && !files.companyDocument && !(isExistingAccount && existingIdentityDocuments.companyDocument)) {
        setMessage("Upload the registered company's business document.");
        return false;
      }
    }
    if (step === 4 && (!ageEligibilityConsent || (verifyIdentityNow && !sellerConsent) || !legalConsent)) {
      setMessage(verifyIdentityNow ? "Confirm you are at least 21 years old, consent to the Ghana Card check and accept the platform agreements." : "Confirm you are at least 21 years old and accept the platform agreements.");
      return false;
    }
    return true;
  }

  async function uploadExistingAccountFile(file: File, documentType: string) {
    const body = new FormData();
    body.append("file", file);
    body.append("documentType", documentType);
    if (documentType === "ghana-card-front") {
      body.append("applicantFirstName", form.firstName.trim());
      body.append("applicantSurname", form.surname.trim());
      body.append("applicantDateOfBirth", form.dateOfBirth);
      body.append("identityAiConsent", String(sellerConsent));
    }
    const response = await fetch("/api/seller/business-documents", {
      method: "POST",
      credentials: "same-origin",
      cache: "no-store",
      body,
    });
    const data = await response.json().catch(() => ({}));
    if (!response.ok) throw new Error(data.error || "A vendor document could not be uploaded securely.");
  }

  async function submitApplication() {
    if (!validateStep()) return;
    setBusy(true);
    setIsError(false);
    setMessage("");
    try {
      const response = await fetch("/api/seller/activate", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          mode,
          shopName,
          description,
          shopPhone,
          shopWhatsapp: whatsappSameAsPhone ? "" : shopWhatsapp,
          whatsappSameAsPhone,
          region,
          town,
        }),
      });
      const data = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(data.error || "Unable to save your selling setup.");
      setSellerStatus("approved");
      setMessage(data.message || "Selling is enabled on your existing account.");
      router.replace("/seller");
      router.refresh();
    } catch (error) {
      setIsError(true);
      setMessage(error instanceof Error ? error.message : "Unable to save your selling setup.");
    } finally {
      setBusy(false);
    }
  }

  function renderPasswordChecklist() {
    return <ul className="seller-password-checklist" aria-label="Password requirements">
      {passwordChecks.map((item) => <li key={item.label} className={item.ok ? "is-valid" : "is-pending"}><span className="seller-password-check-icon" aria-hidden="true">{item.ok ? "✓" : "○"}</span><span>{item.label}</span></li>)}
    </ul>;
  }

  if (authState === "checking") {
    return <main className="app-page kj-auth-screen"><div className="app-shell"><section className="account-card" role="status" aria-live="polite"><h1>Checking your account…</h1><p className="muted">We’ll keep buyer sign-in separate and use your existing account if you are already signed in.</p></section></div></main>;
  }

  if (authState === "blocked") {
    return <main className="app-page kj-auth-screen"><div className="app-shell"><section className="account-card"><h1>Vendor registration unavailable</h1><p className="muted">Sign in with a buyer or vendor account to continue. Staff and privileged accounts cannot be converted into vendor accounts.</p><Link className="button button-primary" href="/account">Go to account</Link></section></div></main>;
  }

  if (isExistingAccount && accountUser?.role === "seller" && ["approved", "suspended"].includes(sellerStatus)) {
    const approved = sellerStatus === "approved";
    return <main className="app-page kj-auth-screen"><div className="app-shell"><Link className="back-link" href="/"><ArrowLeft size={16} /> Kejetia Online Mall</Link><section className="account-card">
      <div className="signed-in-badge">{approved ? "Vendor approved" : "Vendor access restricted"}</div>
      <h1>{approved ? "Your shop is ready" : "Contact vendor support"}</h1>
      <p className="muted">{approved ? "Your vendor account is approved. Continue to the Vendor Centre to manage products and orders." : "Your vendor account is suspended. Contact support for help with the review."}</p>
      <Link className="button button-primary" href="/seller">{approved ? "Open Vendor Centre" : "Check vendor status"}</Link>
      <Link className="button button-soft" href="/account">Account</Link>
    </section></div></main>;
  }

  if (isExistingAccount && accountUser?.role === "seller" && sellerStatus === "pending") {
    return <main className="app-page kj-auth-screen"><div className="app-shell"><Link className="back-link" href="/"><ArrowLeft size={16} /> Kejetia Online Mall</Link><section className="account-card">
      <div className="signed-in-badge">Application under review</div>
      <h1>Your vendor application is being reviewed</h1>
      <p className="muted">You do not need to register again. You can track your status in Vendor Centre. </p>
      <div className="form-stack">
        <label className="field-label">Account email address
          <input type="email" value={form.email} autoComplete="email" readOnly required />
        </label>
        {renderEmailVerificationControls("Verify your account email", "Email verification is required before a pending vendor account can pass the approval checks.", "Email address verified.")}
      </div>
      <Link className="button button-primary" href="/seller">Continue to Vendor Centre</Link>
      <Link className="button button-soft" href="/account">Account</Link>
    </section></div></main>;
  }

  return <main className="app-page account-auth-wallpaper seller-registration-wallpaper">
    <div className="app-shell seller-registration-shell">
      <div className="seller-registration-heading">
        <span className="section-kicker">VENDOR REGISTRATION · KEJETIA ONLINE MALL</span>
        <h1>Vendor Account Registration</h1>
        <p>Create your vendor account and offer your products on Kejetia Online Mall.</p>
        {isExistingAccount && <div className="seller-existing-account-note"><ShieldCheck size={18} /><span>Signed in as <strong>{accountUser?.email || accountUser?.firstName}</strong>. We’ll use this account, including your existing account sign-in, rather than create a duplicate account.</span></div>}
      </div>

      <section className="seller-wizard-card">
        <div className="seller-stepper-scroll">
          <div className="seller-stepper" aria-label="Vendor account registration progress">
            {STEPS.map((item, index) => <div className={index < step ? "seller-stepper-item is-complete" : index === step ? "seller-stepper-item is-current" : "seller-stepper-item"} key={item.title}>
              <div className="seller-stepper-number">{index < step ? <Check size={16} /> : index + 1}</div>
              <span>{item.title}</span>
            </div>)}
          </div>
        </div>
        <div className="seller-progress-meta"><span>Stage {step + 1} of {STEPS.length}</span><span>{stepPercent}% complete</span></div>
        <div className="seller-progress-track" role="progressbar" aria-label="Registration progress" aria-valuemin={0} aria-valuemax={100} aria-valuenow={stepPercent}><span style={{ width: stepPercent + "%" }} /></div>

        <form ref={formRef} className="form-stack seller-wizard-form" onSubmit={handleSubmit} noValidate>
          <div className="seller-step-title">
            <span className="seller-step-icon">{step === 0 ? <UserRound /> : step === 1 ? <Mail /> : step === 2 ? <Building2 /> : step === 3 || step === 4 ? <ShieldCheck /> : <Check />}</span>
            <div><h2>{STEPS[step].title}</h2><p className="muted">{STEPS[step].description}</p></div>
          </div>

          {step === 0 && <section className="form-stack" aria-label="Personal details">
            <div className="form-grid">
              <label className="field-label">Legal first name
                <input value={form.firstName} onChange={(event) => update("firstName", event.target.value)} autoComplete="given-name" maxLength={60} required />
              </label>
              <label className="field-label">Surname
                <input value={form.surname} onChange={(event) => update("surname", event.target.value)} autoComplete="family-name" maxLength={60} required />
              </label>
            </div>
            <label className="field-label">Date of birth
              <input type="date" value={form.dateOfBirth} onChange={(event) => update("dateOfBirth", event.target.value)} min="1900-01-01" max={maxBirthDate} required />
              <small className="muted">Only applicants aged 21 or older are eligible to register as vendors. Your date of birth is private and is not shown publicly.</small>
            </label>
          </section>}

          {step === 1 && <section className="form-stack" aria-label="Email and phone details">
            <label className="field-label"><span><Mail size={15} /> Email Address <strong>Required</strong></span>
              <input type="email" value={form.email} onChange={(event) => changeEmail(event.target.value)} autoComplete="email" maxLength={254} required readOnly={isExistingAccount || Boolean(emailVerificationToken)} />
              <small className="muted">Every account needs a unique email address. Once verified, the email cannot be changed for this registration.</small>
            </label>
            {renderEmailVerificationControls("Verify your email address", "Enter the six-digit code sent to your email. It expires in 10 minutes.", "Email address verified and locked.")}
            <label className="field-label"><span>Ghana Phone number <strong>Required</strong></span>
              <input type="tel" value={formatGhanaMobileInput(form.phone)} onChange={(event) => update("phone", formatGhanaMobileInput(event.target.value))} autoComplete="tel" inputMode="tel" pattern="[+]233[0-9]{9}" minLength={13} maxLength={13} placeholder="+233xxxxxxxxx" aria-describedby="seller-phone-help" required />
              <small id="seller-phone-help" className="muted">Enter exactly 13 characters: +233 followed by nine digits. Use the exact format +233xxxxxxxxx. This is a contact number only; no SMS verification is needed during registration.</small>
            </label>
          </section>}

          {step === 2 && <section className="form-stack" aria-label="Password">
            <h3>Set up your account password</h3>
            <p className="muted">Use at least 8 characters, including an uppercase letter, a lowercase letter, a number and a special character.</p>
            {!isExistingAccount ? <>
              <label className="field-label">Create password
                <span className="seller-password-input"><input type={showPassword ? "text" : "password"} value={password} onChange={(event) => setPassword(event.target.value)} autoComplete="new-password" minLength={8} maxLength={128} required /><button type="button" className="button button-soft" onClick={() => setShowPassword((value) => !value)} aria-label={showPassword ? "Hide password" : "Show password"}>{showPassword ? <EyeOff size={16} aria-hidden="true" /> : <Eye size={16} aria-hidden="true" />}</button></span>
              </label>
              {renderPasswordChecklist()}
              <label className="field-label">Confirm password
                <span className="seller-password-input"><input type={showConfirmPassword ? "text" : "password"} value={confirmPassword} onChange={(event) => setConfirmPassword(event.target.value)} autoComplete="new-password" minLength={8} maxLength={128} required /><button type="button" className="button button-soft" onClick={() => setShowConfirmPassword((value) => !value)} aria-label={showConfirmPassword ? "Hide confirm password" : "Show confirm password"}>{showConfirmPassword ? <EyeOff size={16} aria-hidden="true" /> : <Eye size={16} aria-hidden="true" />}</button></span>
              </label>
            </> : <div className="seller-existing-account-note"><ShieldCheck size={18} /><span>You are already signed in. No new password or duplicate buyer account is needed.</span></div>}
          </section>}

          {step === 2 && <section className="form-stack" aria-label="Shop and dispatch details">

            <h3>Set up your shop</h3>
            <fieldset className="seller-account-type">
              <legend className="field-label">Vendor Account type</legend>
              <div className="seller-account-type-grid">
                <button type="button" className={form.ownershipType === "individual" ? "seller-type-card is-selected" : "seller-type-card"} aria-pressed={form.ownershipType === "individual"} onClick={() => update("ownershipType", "individual")}>
                  <UserRound size={24} /><strong>Individual</strong><span>For a vendor without a registered business or incorporated company.</span>
                </button>
                <button type="button" className={form.ownershipType === "company" ? "seller-type-card is-selected" : "seller-type-card"} aria-pressed={form.ownershipType === "company"} onClick={() => update("ownershipType", "company")}>
                  <Building2 size={24} /><strong>Company</strong><span>For a registered business or incorporated company with supporting documents.</span>
                </button>
              </div>
              <p className="muted">Select the vendor account type for your application.</p>
            </fieldset>

            {form.ownershipType === "company" && <>
              <h3>Registered company details</h3>
              <label className="field-label">Registered company / business name
                <input value={form.companyName} onChange={(event) => update("companyName", event.target.value)} maxLength={150} required />
              </label>
              <label className="field-label">Business certificate number <span className="muted">(optional)</span>
                <input value={form.businessCertificateNumber} onChange={(event) => update("businessCertificateNumber", event.target.value)} maxLength={100} />
              </label>
            </>}
            <label className="field-label">Shop name
              <input value={form.storeName} onChange={(event) => update("storeName", event.target.value)} maxLength={100} required />
              <small className="muted">Use a clear name customers can recognize. Do not impersonate another business or use a brand name in a misleading way. Use only names you are authorized to represent.</small>
            </label>
            <label className="field-label">Business type
              <select value={form.businessType} onChange={(event) => update("businessType", event.target.value as BusinessType)} required>
                <option value="retail">Retail</option><option value="wholesale">Wholesale</option><option value="suppliers">Suppliers</option><option value="manufacturers">Manufacturers</option>
              </select>
            </label>
            <label className="field-label">Store description
              <textarea value={form.description} onChange={(event) => update("description", event.target.value)} maxLength={1000} rows={3} required placeholder="Describe the products you sell and what customers can expect." />
            </label>
            <section className="form-stack" aria-label="Customer contact options">
              <h3>Customer contact options</h3>
              <p className="muted">Choose the number customers should use to call you and the number they should use to contact you on WhatsApp. Your account phone number remains the phone-call contact unless you choose a different WhatsApp number.</p>
              <label className="field-label" style={{ display: "flex", alignItems: "flex-start", gap: 10 }}>
                <input
                  type="checkbox"
                  checked={form.whatsappSameAsPhone}
                  onChange={(event) => update("whatsappSameAsPhone", event.target.checked)}
                  style={{ width: 18, height: 18, marginTop: 3, flexShrink: 0 }}
                />
                <span><strong>Use one phone number for both calls and WhatsApp</strong><small className="muted" style={{ display: "block" }}>Customers will use your verified Ghana phone number for both contact methods.</small></span>
              </label>
              {!form.whatsappSameAsPhone && <label className="field-label">WhatsApp contact number
                <input
                  type="tel"
                  value={formatGhanaMobileInput(form.whatsappPhone)}
                  onChange={(event) => update("whatsappPhone", formatGhanaMobileInput(event.target.value))}
                  autoComplete="tel-national"
                  inputMode="tel"
                  pattern="[+]233[0-9]{9}"
                  minLength={13}
                  maxLength={13}
                  placeholder="+233xxxxxxxxx"
                  aria-describedby="seller-whatsapp-help"
                />
                <small id="seller-whatsapp-help" className="muted">Optional. Enter +233 followed by nine digits, or 0 followed by nine digits. Leave it blank to offer phone calls only.</small>
              </label>}
            </section>
            <h3>Shop and dispatch location</h3>
            <p className="muted">Enter your shop address and dispatch location. GPS verification is optional and can provide an additional location check.</p>
            <div className="field-label">
              <button type="button" onClick={captureShopGps} disabled={gpsBusy || busy} className="secondary-button">
                {gpsBusy ? "Getting GPS location…" : shopGps ? "Capture GPS again" : "Verify shop location with GPS"}
              </button>
              <button type="button" className={mode === "shop" ? "seller-onboarding-choice is-selected" : "seller-onboarding-choice"} aria-pressed={mode === "shop"} onClick={() => setMode("shop")}>
                <Store size={22} />
                <span><strong>Set up a shop (optional)</strong><small>For regular traders who want a public shop name, description, contact details and location.</small></span>
                {mode === "shop" ? <CheckCircle2 size={18} /> : null}
              </button>
              </div>
            </fieldset>

            {mode === "shop" ? (
              <section className="form-stack" aria-label="Customer contact options">
                <h2 className="section-heading">Shop details</h2>
                <label className="field-label">Shop name
                  <input value={shopName} onChange={(event) => setShopName(event.target.value)} maxLength={80} autoComplete="organization" required />
                </label>
                <label className="field-label">Shop description (optional)
                  <textarea value={description} onChange={(event) => setDescription(event.target.value)} maxLength={2000} rows={3} />
                </label>
                <label className="field-label">Shop phone for calls (optional)
                  <input type="tel" inputMode="tel" autoComplete="tel" pattern="[+]233[0-9]{9}" minLength={13} placeholder="+233XXXXXXXXX" value={shopPhone} onChange={(event) => setShopPhone(formatGhanaMobileInput(event.target.value))} />
                </label>
                <label className="field-label">Shop WhatsApp number (optional)
                  <input type="tel" inputMode="tel" autoComplete="tel" pattern="[+]233[0-9]{9}" minLength={13} placeholder="+233XXXXXXXXX" value={whatsappSameAsPhone ? shopPhone : shopWhatsapp} disabled={whatsappSameAsPhone} onChange={(event) => setShopWhatsapp(formatGhanaMobileInput(event.target.value))} />
                </label>
                <label className="checkbox-row">
                  <input type="checkbox" checked={whatsappSameAsPhone} onChange={(event) => setWhatsappSameAsPhone(event.target.checked)} />
                  <span>Use one phone number for both calls and WhatsApp</span>
                </label>
                <div className="form-grid">
                  <label className="field-label">Region (optional)
                    <select value={region} onChange={(event) => setRegion(event.target.value)}>
                      <option value="">Choose a region</option>
                      {GHANA_REGIONS.map((item) => <option key={item} value={item}>{item}</option>)}
                    </select>
                  </label>
                  <label className="field-label">Town or city (optional)
                    <input value={town} onChange={(event) => setTown(event.target.value)} maxLength={80} autoComplete="address-level2" />
                  </label>
                </div>
              </section>
            ) : null}

            <p className="muted">No bank or MoMo payout details, Ghana Card, identity documents or training are required here. Every listing is still reviewed before it becomes public. If you leave WhatsApp blank, buyers can call you but will not see a WhatsApp button.</p>
            {message ? <p className={isError ? "form-message" : "form-message is-success"} role="status" aria-live="polite">{message}</p> : null}
            <button className="button button-primary" type="submit" disabled={busy || sellerStatus === "suspended"}>
              {busy ? "Saving…" : mode === "shop" ? "Save shop and continue" : "Post without a shop"}
            </button>
            <Link href="/seller" className="button button-secondary">Back to Vendor Centre</Link>
          </form>
        )}
      </div>
    </main>
  );
}
