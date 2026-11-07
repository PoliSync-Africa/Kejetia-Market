"use client";

import { FormEvent, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import {
  ArrowLeft, ArrowRight, Building2, Check, CircleAlert, Clock3, FileCheck2,
  Globe2, LockKeyhole, Mail, MapPin, Phone, ShieldCheck, Store, UploadCloud, UserRound,
} from "lucide-react";

type OwnershipType = "individual" | "company";
type BusinessType = "retail" | "wholesale" | "suppliers" | "manufacturers";
type ReferralSource = "facebook" | "tiktok" | "instagram" | "google" | "friend" | "whatsapp" | "advertisement" | "other";
type AccountUser = {
  _id?: { toString?: () => string } | string;
  id?: string;
  firstName: string;
  surname: string;
  email?: string | null;
  phone?: string | null;
  role: string;
  sellerStatus?: string;
  businessType?: BusinessType | null;
  verified?: boolean;
};
type SellerForm = {
  ownershipType: OwnershipType;
  companyName: string;
  country: "Ghana";
  firstName: string;
  surname: string;
  dateOfBirth: string;
  email: string;
  phone: string;
  ghanaCardNumber: string;
  ghanaPostGpsAddress: string;
  region: string;
  townCity: string;
  shopLocation: string;
  dispatchLocation: string;
  storeName: string;
  description: string;
  businessType: BusinessType;
  businessCertificateNumber: string;
  publishStoreName: boolean;
  referralSource: ReferralSource | "";
};
type Files = { cardFront: File | null; cardBack: File | null; passportPhoto: File | null; companyDocument: File | null };

const LEGAL_VERSION = "2026-11-07";
const DRAFT_KEY = "kejetia-seller-registration-draft-v1";
const REGIONS = ["Ahafo", "Ashanti", "Bono", "Bono East", "Central", "Eastern", "Greater Accra", "North East", "Northern", "Oti", "Savannah", "Upper East", "Upper West", "Volta", "Western", "Western North"];
const STEPS = [
  { title: "Country", description: "Choose where your business is based. Kejetia currently supports Ghana-based sellers." },
  { title: "Email & Phone", description: "Enter your legal details and verify the Ghana mobile number you control." },
  { title: "Password", description: "Create a strong password for your seller account." },
  { title: "Shop", description: "Set up your shop and submit the identity documents required by Kejetia Market." },
];

const INITIAL_FORM: SellerForm = {
  ownershipType: "individual",
  companyName: "",
  country: "Ghana",
  firstName: "",
  surname: "",
  dateOfBirth: "",
  email: "",
  phone: "",
  ghanaCardNumber: "",
  ghanaPostGpsAddress: "",
  region: "",
  townCity: "",
  shopLocation: "",
  dispatchLocation: "",
  storeName: "",
  description: "",
  businessType: "retail",
  businessCertificateNumber: "",
  publishStoreName: false,
  referralSource: "",
};

function normalizeGhanaMobile(value: string) {
  const raw = value.trim().replace(/[\s().-]/g, "");
  const normalized = raw.startsWith("+") ? raw : raw.startsWith("0") ? "+233" + raw.slice(1) : raw.startsWith("233") ? "+" + raw : "";
  return /^\+233[25]\d{8}$/.test(normalized) ? normalized : "";
}

function isAdultDate(value: string) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const date = new Date(value + "T00:00:00.000Z");
  if (Number.isNaN(date.getTime()) || date.toISOString().slice(0, 10) !== value) return false;
  const now = new Date();
  let age = now.getUTCFullYear() - date.getUTCFullYear();
  if (now.getUTCMonth() < date.getUTCMonth() || (now.getUTCMonth() === date.getUTCMonth() && now.getUTCDate() < date.getUTCDate())) age--;
  return age >= 18 && date < new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()));
}

function inputFileIsAllowed(file: File | null) {
  return !file || (file.size > 0 && file.size <= 15 * 1024 * 1024);
}

function fileError(file: File | null, label: string) {
  if (!file) return "";
  if (!inputFileIsAllowed(file)) return label + " must be smaller than 15 MB.";
  return "";
}

function safeDraftFromForm(form: SellerForm) {
  // Deliberately exclude names, date of birth, contact details, Ghana Card data,
  // passwords, OTPs and files. Only non-account shop setup fields are retained.
  return {
    ownershipType: form.ownershipType,
    country: form.country,
    region: form.region,
    townCity: form.townCity,
    shopLocation: form.shopLocation,
    dispatchLocation: form.dispatchLocation,
    storeName: form.storeName,
    description: form.description,
    businessType: form.businessType,
    publishStoreName: form.publishStoreName,
    referralSource: form.referralSource,
  };
}

export default function SellerRegistrationPage() {
  const [form, setForm] = useState<SellerForm>(INITIAL_FORM);
  const [files, setFiles] = useState<Files>({ cardFront: null, cardBack: null, passportPhoto: null, companyDocument: null });
  const [existingIdentityDocuments, setExistingIdentityDocuments] = useState({ cardFront: false, cardBack: false, passportPhoto: false, companyDocument: false });
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [step, setStep] = useState(0);
  const [authState, setAuthState] = useState<"checking" | "guest" | "existing" | "blocked">("checking");
  const [accountUser, setAccountUser] = useState<AccountUser | null>(null);
  const [phoneChallengeId, setPhoneChallengeId] = useState("");
  const [phoneCode, setPhoneCode] = useState("");
  const [phoneVerificationToken, setPhoneVerificationToken] = useState("");
  const [profilePhoneVerified, setProfilePhoneVerified] = useState(false);
  const [otpBusy, setOtpBusy] = useState(false);
  const [otpMessage, setOtpMessage] = useState("");
  const [saveDraft, setSaveDraft] = useState(false);
  const [draftRestored, setDraftRestored] = useState(false);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const [success, setSuccess] = useState(false);
  const [uploadProgress, setUploadProgress] = useState("");
  const formRef = useRef<HTMLFormElement | null>(null);

  const isExistingAccount = authState === "existing" && Boolean(accountUser);
  const sellerStatus = String(accountUser?.sellerStatus || "not_applied").toLowerCase();
  const stepPercent = Math.round((step / STEPS.length) * 100);
  const passwordChecks = useMemo(() => [
    { label: "At least 8 characters", ok: password.length >= 8 },
    { label: "An uppercase letter", ok: /[A-Z]/.test(password) },
    { label: "A lowercase letter", ok: /[a-z]/.test(password) },
    { label: "A number", ok: /\d/.test(password) },
    { label: "A special character", ok: /[^A-Za-z0-9]/.test(password) },
  ], [password]);
  const passwordValid = passwordChecks.every((item) => item.ok);
  const maxBirthDate = new Date(Date.UTC(new Date().getUTCFullYear() - 18, new Date().getUTCMonth(), new Date().getUTCDate())).toISOString().slice(0, 10);

  useEffect(() => {
    let active = true;
    async function loadSession() {
      try {
        const response = await fetch("/api/auth/me", { cache: "no-store", credentials: "same-origin" });
        const data = await response.json().catch(() => ({}));
        if (!active) return;
        if (!response.ok || data.authenticated !== true || !data.user) {
          setAuthState("guest");
          return;
        }
        const user = data.user as AccountUser;
        setAccountUser(user);
        if (!["buyer", "seller"].includes(String(user.role).toLowerCase())) {
          setAuthState("blocked");
          return;
        }
        setAuthState("existing");
        setForm((current) => ({
          ...current,
          firstName: user.firstName || current.firstName,
          surname: user.surname || current.surname,
          email: user.email || current.email,
          phone: user.phone || current.phone,
          businessType: user.businessType || current.businessType,
        }));
        const profileResponse = await fetch("/api/seller/onboard", { cache: "no-store", credentials: "same-origin" });
        const profileData = await profileResponse.json().catch(() => ({}));
        if (!active || !profileResponse.ok) return;
        setProfilePhoneVerified(profileData.phoneVerified === true);
        setExistingIdentityDocuments({
          cardFront: profileData.identityDocuments?.ghanaCardFront === true,
          cardBack: profileData.identityDocuments?.ghanaCardBack === true,
          passportPhoto: profileData.identityDocuments?.passportPhoto === true,
          companyDocument: Number(profileData.businessDocumentCount || 0) > 0,
        });
        setForm((current) => ({
          ...current,
          firstName: user.firstName || profileData.legalFirstName || current.firstName,
          surname: user.surname || profileData.legalSurname || current.surname,
          email: user.email || current.email,
          phone: profileData.phone || user.phone || current.phone,
          dateOfBirth: profileData.dateOfBirth || current.dateOfBirth,
          ghanaCardNumber: profileData.ghanaCardNumber || current.ghanaCardNumber,
          ghanaPostGpsAddress: profileData.ghanaPostGpsAddress || current.ghanaPostGpsAddress,
          region: profileData.region || current.region,
          townCity: profileData.townCity || current.townCity,
          shopLocation: profileData.shopLocation || current.shopLocation,
          dispatchLocation: profileData.dispatchLocation || current.dispatchLocation,
          storeName: profileData.storeName || current.storeName,
          description: profileData.description || current.description,
          country: profileData.country === "Ghana" ? "Ghana" : current.country,
          businessType: profileData.businessType || current.businessType,
          businessCertificateNumber: profileData.businessCertificateNumber || current.businessCertificateNumber,
          ownershipType: profileData.ownershipType === "company" ? "company" : current.ownershipType,
          companyName: profileData.companyName || current.companyName,
          referralSource: profileData.referralSource || current.referralSource,
        }));
      } catch {
        if (active) setAuthState("guest");
      }
    }
    void loadSession();
    return () => { active = false; };
  }, []);

  useEffect(() => {
    if (authState !== "guest") return;
    try {
      const stored = window.sessionStorage.getItem(DRAFT_KEY);
      if (!stored) return;
      const parsed = JSON.parse(stored) as Partial<ReturnType<typeof safeDraftFromForm>>;
      setForm((current) => ({ ...current, ...parsed, country: "Ghana" }));
      setSaveDraft(true);
      setDraftRestored(true);
    } catch {
      try { window.sessionStorage.removeItem(DRAFT_KEY); } catch { /* Session storage may be disabled. */ }
    }
  }, [authState]);

  useEffect(() => {
    if (!saveDraft) return;
    try { window.sessionStorage.setItem(DRAFT_KEY, JSON.stringify(safeDraftFromForm(form))); } catch { /* The form remains usable when storage is unavailable. */ }
  }, [form, saveDraft]);

  function update<K extends keyof SellerForm>(key: K, value: SellerForm[K]) {
    setForm((current) => ({ ...current, [key]: value }));
  }

  function changePhone(value: string) {
    setForm((current) => ({ ...current, phone: value }));
    setProfilePhoneVerified(false);
    setPhoneVerificationToken("");
    setPhoneChallengeId("");
    setPhoneCode("");
    setOtpMessage(value ? "Verify this mobile number before continuing." : "");
  }

  function changeEmail(value: string) {
    setForm((current) => ({ ...current, email: value }));
    setProfilePhoneVerified(false);
    setPhoneVerificationToken("");
    setPhoneChallengeId("");
    setPhoneCode("");
    setOtpMessage(value ? "Changing the email address requires verifying the mobile number again." : "");
  }

  function chooseFile(key: keyof Files, file: File | null) {
    const error = fileError(file, key === "companyDocument" ? "Company document" : "Identity document");
    if (error) {
      setMessage(error);
      setFiles((current) => ({ ...current, [key]: null }));
      return;
    }
    setMessage("");
    setFiles((current) => ({ ...current, [key]: file }));
  }

  async function requestPhoneCode() {
    setMessage("");
    setOtpMessage("");
    const phone = normalizeGhanaMobile(form.phone);
    if (!phone) {
      setOtpMessage("Enter a valid Ghana mobile number, for example 0241234567.");
      return;
    }
    if (!form.email.trim() || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(form.email.trim())) {
      setOtpMessage("Enter a valid email address before verifying your mobile number.");
      return;
    }
    if (form.phone !== phone) setForm((current) => ({ ...current, phone }));
    setOtpBusy(true);
    try {
      const response = await fetch("/api/seller/phone-verification/request", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "same-origin",
        cache: "no-store",
        body: JSON.stringify({ email: form.email.trim(), phone }),
      });
      const data = await response.json().catch(() => ({}));
      if (!response.ok) {
        setOtpMessage(data.error || "Could not send the verification code.");
        return;
      }
      setPhoneChallengeId(String(data.challengeId || ""));
      setPhoneVerificationToken("");
      setOtpMessage(data.message || "Verification code sent. It expires in 10 minutes.");
    } catch {
      setOtpMessage("We could not reach the mobile verification service. Try again.");
    } finally {
      setOtpBusy(false);
    }
  }

  async function verifyPhoneCode() {
    if (!phoneChallengeId) {
      setOtpMessage("Request a verification code first.");
      return;
    }
    if (!/^\d{6}$/.test(phoneCode.trim())) {
      setOtpMessage("Enter the six-digit code sent to your mobile number.");
      return;
    }
    setOtpBusy(true);
    setOtpMessage("");
    try {
      const response = await fetch("/api/seller/phone-verification/verify", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "same-origin",
        cache: "no-store",
        body: JSON.stringify({ challengeId: phoneChallengeId, code: phoneCode.trim() }),
      });
      const data = await response.json().catch(() => ({}));
      if (!response.ok || data.verified !== true || typeof data.verificationToken !== "string") {
        setOtpMessage(data.error || "The code could not be verified.");
        return;
      }
      setPhoneVerificationToken(data.verificationToken);
      setOtpMessage("Mobile number verified. You can continue registration.");
    } catch {
      setOtpMessage("We could not verify the code. Check your connection and try again.");
    } finally {
      setOtpBusy(false);
    }
  }

  function validateStep() {
    setMessage("");
    if (!formRef.current?.reportValidity()) return false;
    if (step === 1) {
      if (!isAdultDate(form.dateOfBirth)) {
        setMessage("Seller applicants must be at least 18. Enter a valid date of birth.");
        return false;
      }
      if (!normalizeGhanaMobile(form.phone)) {
        setOtpMessage("Enter a valid Ghana mobile number.");
        setMessage("Check the mobile number before continuing.");
        return false;
      }
      if (!phoneVerificationToken) {
        setOtpMessage("Verify your mobile number before continuing.");
        setMessage("Mobile verification is required for seller registration.");
        return false;
      }
    }
    if (step === 2) {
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
      if (
        (!files.cardFront && !(isExistingAccount && existingIdentityDocuments.cardFront)) ||
        (!files.cardBack && !(isExistingAccount && existingIdentityDocuments.cardBack)) ||
        (!files.passportPhoto && !(isExistingAccount && existingIdentityDocuments.passportPhoto))
      ) {
        setMessage("Upload any missing Ghana Card images and passport-size photo before submitting.");
        return false;
      }
      if (form.ownershipType === "company" && !files.companyDocument && !(isExistingAccount && existingIdentityDocuments.companyDocument)) {
        setMessage("Upload the registered company's business document.");
        return false;
      }
      if (!sellerConsent || !legalConsent) {
        setMessage("Accept the seller verification consent and platform agreements to submit.");
        return false;
      }
    }
    return true;
  }

  const [sellerConsent, setSellerConsent] = useState(false);
  const [legalConsent, setLegalConsent] = useState(false);

  async function uploadExistingAccountFile(file: File, documentType: string) {
    const body = new FormData();
    body.append("file", file);
    body.append("documentType", documentType);
    const response = await fetch("/api/seller/business-documents", {
      method: "POST",
      credentials: "same-origin",
      cache: "no-store",
      body,
    });
    const data = await response.json().catch(() => ({}));
    if (!response.ok) throw new Error(data.error || "A seller document could not be uploaded securely.");
  }

  async function submitApplication() {
    if (!validateStep()) return;
    setBusy(true);
    setMessage("");
    setUploadProgress("");
    try {
      if (isExistingAccount) {
        const uploads: Array<[keyof Files, string, string]> = [
          ["cardFront", "ghana-card-front", "Uploading Ghana Card front…"],
          ["cardBack", "ghana-card-back", "Uploading Ghana Card back…"],
          ["passportPhoto", "passport-photo", "Uploading passport-size photo…"],
        ];
        for (const [key, type, label] of uploads) {
          const file = files[key];
          if (file) {
            setUploadProgress(label);
            await uploadExistingAccountFile(file, type);
          }
        }
        if (form.ownershipType === "company" && files.companyDocument) {
          setUploadProgress("Uploading company registration document…");
          await uploadExistingAccountFile(files.companyDocument, "business-document");
        }

        setUploadProgress("Submitting seller application…");
        const response = await fetch("/api/seller/onboard", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          credentials: "same-origin",
          cache: "no-store",
          body: JSON.stringify({
            legalFirstName: form.firstName,
            legalSurname: form.surname,
            dateOfBirth: form.dateOfBirth,
            ghanaCardNumber: form.ghanaCardNumber,
            phone: normalizeGhanaMobile(form.phone),
            phoneVerificationChallengeId: phoneChallengeId,
            phoneVerificationToken,
            ghanaPostGpsAddress: form.ghanaPostGpsAddress,
            townCity: form.townCity,
            shopLocation: form.shopLocation,
            dispatchLocation: form.dispatchLocation,
            storeName: form.storeName,
            publishStoreName: form.publishStoreName,
            description: form.description,
            country: form.country,
            region: form.region,
            businessCertificateNumber: form.businessCertificateNumber,
            businessType: form.businessType,
            ownershipType: form.ownershipType,
            companyName: form.companyName,
            referralSource: form.referralSource,
            consent: sellerConsent,
            legalConsent,
            legalVersion: LEGAL_VERSION,
          }),
        });
        const data = await response.json().catch(() => ({}));
        if (!response.ok) throw new Error(data.error || "Unable to submit your seller application.");
        try { window.sessionStorage.removeItem(DRAFT_KEY); } catch { /* Ignore unavailable session storage. */ }
        setSuccess(true);
        setUploadProgress("");
        setMessage(data.message || "Seller application submitted for review.");
        return;
      }

      const payload = new FormData();
      const values: Record<string, string> = {
        firstName: form.firstName.trim(),
        surname: form.surname.trim(),
        email: form.email.trim().toLowerCase(),
        phone: normalizeGhanaMobile(form.phone),
        password,
        accountType: "seller",
        ownershipType: form.ownershipType,
        companyName: form.companyName.trim(),
        businessType: form.businessType,
        dateOfBirth: form.dateOfBirth,
        ghanaCardNumber: form.ghanaCardNumber.trim().toUpperCase(),
        phoneVerificationChallengeId: phoneChallengeId,
        phoneVerificationToken,
        sellerConsent: String(sellerConsent),
        legalConsent: String(legalConsent),
        legalVersion: LEGAL_VERSION,
        ghanaPostGpsAddress: form.ghanaPostGpsAddress.trim().toUpperCase(),
        shopLocation: form.shopLocation.trim(),
        dispatchLocation: form.dispatchLocation.trim(),
        townCity: form.townCity.trim(),
        storeName: form.storeName.trim(),
        publishStoreName: String(form.publishStoreName),
        description: form.description.trim(),
        country: form.country,
        region: form.region,
        businessCertificateNumber: form.businessCertificateNumber.trim(),
        referralSource: form.referralSource,
      };
      for (const [key, value] of Object.entries(values)) payload.append(key, value);
      if (files.cardFront) payload.append("ghanaCardFront", files.cardFront);
      if (files.cardBack) payload.append("ghanaCardBack", files.cardBack);
      if (files.passportPhoto) payload.append("passportPhoto", files.passportPhoto);
      if (form.ownershipType === "company" && files.companyDocument) payload.append("businessDocuments", files.companyDocument);

      setUploadProgress("Creating your seller account and securely saving documents…");
      const response = await fetch("/api/auth/signup", {
        method: "POST",
        credentials: "same-origin",
        cache: "no-store",
        body: payload,
      });
      const data = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(data.error || "Unable to create your seller account.");
      try { window.sessionStorage.removeItem(DRAFT_KEY); } catch { /* Ignore unavailable session storage. */ }
      if (data.requiresEmailVerification === true) {
        window.location.assign("/verify-email?email=" + encodeURIComponent(data.email || form.email) + "&returnTo=%2Fseller");
        return;
      }
      setSuccess(true);
      setUploadProgress("");
      setMessage(data.message || "Seller account created. Your application is awaiting review.");
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "We could not submit your application. Your saved account and shop details have not been intentionally cleared.");
    } finally {
      setBusy(false);
      setUploadProgress("");
    }
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!validateStep()) return;
    if (step < STEPS.length - 1) {
      setStep((current) => Math.min(STEPS.length - 1, current + 1));
      window.scrollTo({ top: 0, behavior: "smooth" });
      return;
    }
    await submitApplication();
  }

  function renderPasswordChecklist() {
    return <ul className="seller-password-checklist" aria-label="Password requirements">
      {passwordChecks.map((item) => <li key={item.label} className={item.ok ? "is-valid" : ""}><span aria-hidden="true">{item.ok ? "✓" : "○"}</span> {item.label}</li>)}
    </ul>;
  }

  if (authState === "checking") {
    return <main className="app-page"><div className="app-shell"><section className="account-card" role="status" aria-live="polite"><h1>Checking your account…</h1><p className="muted">We’ll keep buyer sign-in separate and use your existing account if you are already signed in.</p></section></div></main>;
  }

  if (authState === "blocked") {
    return <main className="app-page"><div className="app-shell"><section className="account-card"><h1>Seller registration unavailable</h1><p className="muted">Sign in with a buyer or seller account to continue. Staff and privileged accounts cannot be converted into seller accounts.</p><Link className="button button-primary" href="/account">Go to account</Link></section></div></main>;
  }

  if (isExistingAccount && accountUser?.role === "seller" && ["approved", "suspended"].includes(sellerStatus)) {
    const approved = sellerStatus === "approved";
    return <main className="app-page"><div className="app-shell"><Link className="back-link" href="/"><ArrowLeft size={16} /> Kejetia Market</Link><section className="account-card">
      <div className="signed-in-badge">{approved ? "Seller approved" : "Seller access restricted"}</div>
      <h1>{approved ? "Your shop is ready" : "Contact seller support"}</h1>
      <p className="muted">{approved ? "Your seller account is approved. Continue to the Seller Centre to manage products and orders." : "Your seller account is suspended. Contact support for help with the review."}</p>
      <Link className="button button-primary" href="/seller">{approved ? "Open Seller Centre" : "Check seller status"}</Link>
      <Link className="button button-soft" href="/account">Account</Link>
    </section></div></main>;
  }

  if (isExistingAccount && accountUser?.role === "seller" && sellerStatus === "pending") {
    return <main className="app-page"><div className="app-shell"><Link className="back-link" href="/"><ArrowLeft size={16} /> Kejetia Market</Link><section className="account-card">
      <div className="signed-in-badge">Application under review</div>
      <h1>Your seller application is being reviewed</h1>
      <p className="muted">You do not need to register again. You can track your status in Seller Centre. If your application was submitted before mobile verification was introduced, verify the number on your application below.</p>
      {profilePhoneVerified && !phoneVerificationToken ? <p className="seller-verified-line"><Check size={16} /> A verified mobile number is already recorded for your application.</p> : <div className="form-stack">
        <label className="field-label">Seller mobile number
          <input type="tel" value={form.phone} onChange={(event) => changePhone(event.target.value)} autoComplete="tel" placeholder="024 123 4567 or +233 24 123 4567" required />
        </label>
        <div className="seller-phone-verification">
          <button type="button" className="button button-soft" onClick={() => void requestPhoneCode()} disabled={otpBusy || !form.phone || !form.email}>{otpBusy ? "Sending…" : phoneChallengeId ? "Resend code" : "Send verification code"}</button>
          {phoneChallengeId && <div className="form-grid">
            <label className="field-label">Six-digit SMS code
              <input value={phoneCode} onChange={(event) => setPhoneCode(event.target.value.replace(/\D/g, "").slice(0, 6))} inputMode="numeric" autoComplete="one-time-code" pattern="[0-9]{6}" maxLength={6} placeholder="000000" required />
            </label>
            <div className="seller-code-actions"><button type="button" className="button button-primary" onClick={() => void verifyPhoneCode()} disabled={otpBusy || phoneVerificationToken.length > 0}>{phoneVerificationToken ? "Verified" : otpBusy ? "Checking…" : "Verify code"}</button></div>
          </div>}
          {otpMessage && <p className={phoneVerificationToken ? "form-message is-success" : "form-message"} role="status" aria-live="polite">{otpMessage}</p>}
        </div>
      </div>}
      <Link className="button button-primary" href="/seller">Continue to Seller Centre</Link>
      <Link className="button button-soft" href="/account">Account</Link>
    </section></div></main>;
  }

  if (success) {
    return <main className="app-page"><div className="app-shell"><section className="account-card seller-registration-success">
      <div className="seller-progress-meta"><span>Registration complete</span><span>100% complete</span></div>
      <div className="seller-progress-track" role="progressbar" aria-label="Seller registration complete" aria-valuemin={0} aria-valuemax={100} aria-valuenow={100}><span style={{ width: "100%" }} /></div>
      <div className="seller-success-icon"><Check size={30} /></div>
      <span className="section-kicker">APPLICATION RECEIVED</span>
      <h1>Your seller application has been submitted</h1>
      <p className="muted">{message || "We’ll review your seller details and identity documents. You can track the status in your Seller Centre."}</p>
      <div className="seller-review-steps">
        <span className="seller-review-step is-complete">Registration completed</span>
        <span className="seller-review-step is-current">Verification in progress</span>
        <span className="seller-review-step">Seller access after approval</span>
      </div>
      <p className="muted">New accounts must verify their email before signing in. Phone verification is required for seller registration.</p>
      <Link className="button button-primary" href="/seller">Open Seller Centre</Link>
      <Link className="button button-soft" href="/">Return to marketplace</Link>
    </section></div></main>;
  }

  return <main className="app-page">
    <div className="app-shell seller-registration-shell">
      <Link className="back-link" href="/"><ArrowLeft size={16} /> Kejetia Market Online Shopping Mall</Link>
      <div className="seller-registration-heading">
        <span className="section-kicker">SELL ON KEJETIA MARKET</span>
        <h1>Create your seller account</h1>
        <p>Complete four guided stages, one page at a time. Continue moves you forward; Back lets you review earlier details.</p>
        {isExistingAccount && <div className="seller-existing-account-note"><ShieldCheck size={18} /><span>Signed in as <strong>{accountUser?.email || accountUser?.firstName}</strong>. We’ll use this account, including your existing Google sign-in, rather than create a duplicate account.</span></div>}
      </div>

      <section className="seller-wizard-card">
        <div className="seller-stepper" aria-label="Seller registration progress">
          {STEPS.map((item, index) => <div className={index < step ? "seller-stepper-item is-complete" : index === step ? "seller-stepper-item is-current" : "seller-stepper-item"} key={item.title}>
            <div className="seller-stepper-number">{index < step ? <Check size={16} /> : index + 1}</div>
            <span>{item.title}</span>
          </div>)}
        </div>
        <div className="seller-progress-meta"><span>Stage {step + 1} of {STEPS.length}</span><span>{stepPercent}% complete</span></div>
        <div className="seller-progress-track" role="progressbar" aria-label="Registration progress" aria-valuemin={0} aria-valuemax={100} aria-valuenow={stepPercent}><span style={{ width: stepPercent + "%" }} /></div>

        <form ref={formRef} className="form-stack seller-wizard-form" onSubmit={handleSubmit} noValidate>
          <div className="seller-step-title">
            <span className="seller-step-icon">{step === 0 ? <MapPin /> : step === 1 ? <Mail /> : step === 2 ? <LockKeyhole /> : <Store />}</span>
            <div><h2>{STEPS[step].title}</h2><p className="muted">{STEPS[step].description}</p></div>
          </div>

          {step === 0 && <section className="form-stack" aria-labelledby="seller-country-heading">
            <h3 id="seller-country-heading">Select the country or region where your business is located.</h3>
            <div className="seller-region-choice-grid" role="group" aria-label="Business location">
              <div className="seller-region-choice is-selected" aria-label="Local business based in Ghana">
                <MapPin size={23} />
                <strong>Local</strong>
                <span>Business based in Ghana</span>
                <small>Available</small>
              </div>
              <button type="button" className="seller-region-choice is-unavailable" disabled aria-disabled="true" title="International seller registration is not currently supported">
                <Globe2 size={23} />
                <strong>International</strong>
                <span>Business based outside Ghana</span>
                <small>Not currently supported</small>
              </button>
            </div>
            <label className="field-label">Country / region of operation
              <select value={form.country} onChange={() => update("country", "Ghana")} required>
                <option value="Ghana">Ghana</option>
              </select>
            </label>
            <p className="seller-onboarding-policy-note">Kejetia currently accepts Ghana-based sellers. Seller registration requires a Ghana mobile number, GhanaPostGPS address, Ghana Card and identity verification.</p>
          </section>}

          {step === 1 && <section className="form-stack" aria-label="Email and phone details">

            <div className="form-grid">
              <label className="field-label">Legal first name
                <input value={form.firstName} onChange={(event) => update("firstName", event.target.value)} autoComplete="given-name" maxLength={60} required />
              </label>
              <label className="field-label">Surname
                <input value={form.surname} onChange={(event) => update("surname", event.target.value)} autoComplete="family-name" maxLength={60} required />
              </label>
            </div>
            <label className="field-label">Date of birth
              <input type="date" value={form.dateOfBirth} onChange={(event) => update("dateOfBirth", event.target.value)} max={maxBirthDate} required />
              <small className="muted">Seller applicants must be at least 18. Your date of birth is private and is not shown on public listings.</small>
            </label>
            <div className="form-grid">
              <label className="field-label"><span><Mail size={15} /> Email address</span>
                <input type="email" value={form.email} onChange={(event) => changeEmail(event.target.value)} autoComplete="email" maxLength={254} required readOnly={isExistingAccount} />
                {isExistingAccount && <small className="muted">This is your existing account email and cannot be changed in seller registration.</small>}
              </label>
              <label className="field-label"><span><Phone size={15} /> Mobile phone</span>
                <input type="tel" value={form.phone} onChange={(event) => changePhone(event.target.value)} autoComplete="tel" placeholder="024 123 4567 or +233 24 123 4567" required />
                <small className="muted">A Ghana mobile number is required. Landline numbers are not accepted.</small>
              </label>
            </div>
            <div className="seller-phone-verification">
              <div><h3>Verify your mobile number</h3><p className="muted">We’ll text a one-time code to {normalizeGhanaMobile(form.phone) || "your Ghana mobile number"}. Codes expire after 10 minutes and are limited to five incorrect attempts.</p></div>
              <button type="button" className="button button-soft" onClick={() => void requestPhoneCode()} disabled={otpBusy || !form.phone || !form.email}>{otpBusy ? "Sending…" : phoneChallengeId ? "Resend code" : "Send verification code"}</button>
              {phoneChallengeId && <div className="form-grid">
                <label className="field-label">Six-digit SMS code
                  <input value={phoneCode} onChange={(event) => setPhoneCode(event.target.value.replace(/\D/g, "").slice(0, 6))} inputMode="numeric" autoComplete="one-time-code" pattern="[0-9]{6}" maxLength={6} placeholder="000000" required />
                </label>
                <div className="seller-code-actions"><button type="button" className="button button-primary" onClick={() => void verifyPhoneCode()} disabled={otpBusy || phoneVerificationToken.length > 0}>{phoneVerificationToken ? "Verified" : otpBusy ? "Checking…" : "Verify code"}</button></div>
              </div>}
              {otpMessage && <p className={phoneVerificationToken ? "form-message is-success" : "form-message"} role="status" aria-live="polite">{otpMessage}</p>}
              {phoneVerificationToken && <p className="seller-verified-line"><Check size={16} /> Mobile number verified for this application.</p>}
            </div>
          </section>}

          {step === 2 && <section className="form-stack" aria-label="Password">
            <h3>Set up your account password</h3>
            <p className="muted">Use at least 8 characters, including an uppercase letter, a lowercase letter, a number and a special character.</p>
            {!isExistingAccount ? <>
              <label className="field-label">Create password
                <span className="seller-password-input"><input type={showPassword ? "text" : "password"} value={password} onChange={(event) => setPassword(event.target.value)} autoComplete="new-password" minLength={8} maxLength={128} required /><button type="button" className="button button-soft" onClick={() => setShowPassword((value) => !value)} aria-label={showPassword ? "Hide password" : "Show password"}>{showPassword ? "Hide" : "Show"}</button></span>
              </label>
              {renderPasswordChecklist()}
              <label className="field-label">Confirm password
                <input type={showPassword ? "text" : "password"} value={confirmPassword} onChange={(event) => setConfirmPassword(event.target.value)} autoComplete="new-password" minLength={8} maxLength={128} required />
              </label>
            </> : <div className="seller-existing-account-note"><ShieldCheck size={18} /><span>You are already signed in. No new password or duplicate buyer account is needed.</span></div>}
          </section>}

          {step === 3 && <section className="form-stack" aria-label="Shop, identity verification and agreements">
            <h3>Set up your shop</h3>
            <fieldset className="seller-account-type">
              <legend className="field-label">Seller account type</legend>
              <div className="seller-account-type-grid">
                <button type="button" className={form.ownershipType === "individual" ? "seller-type-card is-selected" : "seller-type-card"} aria-pressed={form.ownershipType === "individual"} onClick={() => update("ownershipType", "individual")}>
                  <UserRound size={24} /><strong>Individual</strong><span>For a seller without a registered business or incorporated company.</span>
                </button>
                <button type="button" className={form.ownershipType === "company" ? "seller-type-card is-selected" : "seller-type-card"} aria-pressed={form.ownershipType === "company"} onClick={() => update("ownershipType", "company")}>
                  <Building2 size={24} /><strong>Company</strong><span>For a registered business or incorporated company with supporting documents.</span>
                </button>
              </div>
              <p className="muted">Choose carefully. This choice will be recorded with your application. Corrections after submission require a support review.</p>
            </fieldset>

            {form.ownershipType === "company" && <>
              <h3>Registered company details</h3>
              <label className="field-label">Registered company / business name
                <input value={form.companyName} onChange={(event) => update("companyName", event.target.value)} maxLength={150} required />
              </label>
              <label className="field-label">Business registration / certificate number
                <input value={form.businessCertificateNumber} onChange={(event) => update("businessCertificateNumber", event.target.value)} maxLength={100} required />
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
            <h3>Shop and dispatch location</h3>
            <p className="muted">Tell us where the shop is located and where products will be stored and shipped from. These may be different locations.</p>
            <div className="form-grid">
              <label className="field-label">Region
                <select value={form.region} onChange={(event) => update("region", event.target.value)} required>
                  <option value="">Select a region</option>{REGIONS.map((region) => <option key={region} value={region}>{region}</option>)}
                </select>
              </label>
              <label className="field-label">Town / city
                <input value={form.townCity} onChange={(event) => update("townCity", event.target.value)} autoComplete="address-level2" maxLength={100} required />
              </label>
              <label className="field-label">Shop area / street address
                <input value={form.shopLocation} onChange={(event) => update("shopLocation", event.target.value)} autoComplete="street-address" maxLength={200} required placeholder="Market, street, shop number or landmark" />
              </label>
              <label className="field-label">GhanaPostGPS digital address
                <input value={form.ghanaPostGpsAddress} onChange={(event) => update("ghanaPostGpsAddress", event.target.value.toUpperCase())} maxLength={30} required placeholder="e.g. GA-123-4567" />
              </label>
            </div>
            <label className="field-label">Stock / dispatch location
              <input value={form.dispatchLocation} onChange={(event) => update("dispatchLocation", event.target.value)} maxLength={200} required placeholder="Where products will be stored and dispatched from" />
            </label>
            <label className="field-label">Where did you hear about Kejetia Market? <span className="muted">(optional)</span>
              <select value={form.referralSource} onChange={(event) => update("referralSource", event.target.value as ReferralSource | "")}>
                <option value="">Prefer not to say</option><option value="facebook">Facebook</option><option value="tiktok">TikTok</option><option value="instagram">Instagram</option><option value="google">Google / online search</option><option value="friend">Friend or family</option><option value="whatsapp">WhatsApp</option><option value="advertisement">Advertisement</option><option value="other">Other</option>
              </select>
            </label>
            <label className="legal-consent"><input type="checkbox" checked={form.publishStoreName} onChange={(event) => update("publishStoreName", event.target.checked)} /><span>Show my shop name on my product listings. If unchecked, the shop name will not be displayed publicly where this setting applies.</span></label>
            <div className="seller-onboarding-kyc-panel" aria-label="Identity documents and agreements">
           <h3>Identity verification</h3>
            <p className="muted">Upload clear, readable documents. Each file must be 15 MB or smaller. Identity documents are stored privately for seller review and must never be uploaded as public product images.</p>
            <label className="field-label">Ghana Card number
              <input value={form.ghanaCardNumber} onChange={(event) => update("ghanaCardNumber", event.target.value.toUpperCase())} pattern="GHA-[0-9]{9}-[0-9]" title="Use the format GHA-XXXXXXXXX-X" autoComplete="off" placeholder="GHA-XXXXXXXXX-X" required />
            </label>
            <div className="seller-document-grid">
              <label className="seller-document-upload"><UploadCloud size={22} /><strong>Ghana Card — front</strong><span>{files.cardFront?.name || (isExistingAccount && existingIdentityDocuments.cardFront ? "Already on file" : "Choose JPG, PNG or WebP")}</span><input type="file" accept="image/jpeg,image/png,image/webp" onChange={(event) => chooseFile("cardFront", event.target.files?.[0] || null)} required={!files.cardFront && !(isExistingAccount && existingIdentityDocuments.cardFront)} /><small>Required · max 15 MB</small></label>
              <label className="seller-document-upload"><UploadCloud size={22} /><strong>Ghana Card — back</strong><span>{files.cardBack?.name || (isExistingAccount && existingIdentityDocuments.cardBack ? "Already on file" : "Choose JPG, PNG or WebP")}</span><input type="file" accept="image/jpeg,image/png,image/webp" onChange={(event) => chooseFile("cardBack", event.target.files?.[0] || null)} required={!files.cardBack && !(isExistingAccount && existingIdentityDocuments.cardBack)} /><small>Required · max 15 MB</small></label>
              <label className="seller-document-upload"><UploadCloud size={22} /><strong>Passport-size photo</strong><span>{files.passportPhoto?.name || (isExistingAccount && existingIdentityDocuments.passportPhoto ? "Already on file" : "Choose a recent photo")}</span><input type="file" accept="image/jpeg,image/png,image/webp" onChange={(event) => chooseFile("passportPhoto", event.target.files?.[0] || null)} required={!files.passportPhoto && !(isExistingAccount && existingIdentityDocuments.passportPhoto)} /><small>Required · max 15 MB</small></label>
              {form.ownershipType === "company" && <label className="seller-document-upload"><UploadCloud size={22} /><strong>Company registration document</strong><span>{files.companyDocument?.name || (isExistingAccount && existingIdentityDocuments.companyDocument ? "Already on file" : "Choose business certificate / registration record")}</span><input type="file" accept="image/jpeg,image/png,image/webp,application/pdf,.pdf" onChange={(event) => chooseFile("companyDocument", event.target.files?.[0] || null)} required={!files.companyDocument && !(isExistingAccount && existingIdentityDocuments.companyDocument)} /><small>Required for Company accounts · max 15 MB</small></label>}
            </div>
            <div className="seller-document-security"><LockKeyhole size={18} /><span>Documents are uploaded to private storage for verification. We do not publish identity documents on your storefront.</span></div>
            <section className="legal-consent-panel" aria-labelledby="seller-legal-heading">
              <h3 id="seller-legal-heading">Review and accept the agreements</h3>
              <ul className="legal-document-links">
                <li><Link href="/legal#terms" target="_blank">Terms and Conditions</Link></li>
                <li><Link href="/legal#seller-agreement" target="_blank">Seller Agreement</Link></li>
                <li><Link href="/legal#refunds" target="_blank">Refunds, Returns and Cancellations</Link></li>
                <li><Link href="/legal#privacy" target="_blank">Privacy and Personal Data Policy</Link></li>
                <li><Link href="/legal#delivery" target="_blank">Delivery and Order Tracking Policy</Link></li>
                <li><Link href="/seller-policies" target="_blank">Seller policies and guidelines</Link></li>
              </ul>
              <label className="legal-consent"><input type="checkbox" checked={sellerConsent} onChange={(event) => setSellerConsent(event.target.checked)} required /><span>I consent to Kejetia Market processing my identity and contact details for seller verification and review.</span></label>
              <label className="legal-consent"><input type="checkbox" checked={legalConsent} onChange={(event) => setLegalConsent(event.target.checked)} required /><span>I confirm that I have read and agree to the applicable terms, Seller Agreement, policies and Privacy Notice. Kejetia Market will record this acceptance and policy version.</span></label>
            </section>
            </div>
          </section>}

          {message && <div className="form-message" role="alert" aria-live="assertive"><CircleAlert size={17} /> {message}</div>}
          {uploadProgress && <div className="seller-upload-progress" role="status" aria-live="polite"><Clock3 size={17} /> {uploadProgress}</div>}
          <div className="seller-wizard-footer">
            <button type="button" className="button button-soft" onClick={() => { setMessage(""); setStep((current) => Math.max(0, current - 1)); }} disabled={step === 0 || busy}><ArrowLeft size={16} /> Back</button>
            <div className="seller-wizard-footer-right">
              {step === 3 && <label className="seller-save-draft"><input type="checkbox" checked={saveDraft} onChange={(event) => {
                const enabled = event.target.checked;
                setSaveDraft(enabled);
                if (!enabled) { try { window.sessionStorage.removeItem(DRAFT_KEY); } catch { /* Ignore unavailable session storage. */ } }
              }} /> Save shop details in this tab</label>}
              {step < STEPS.length - 1
                ? <button type="submit" className="button button-primary" disabled={busy}>{step === 2 && !isExistingAccount ? "Continue securely" : "Continue"} <ArrowRight size={16} /></button>
                : <button type="submit" className="button button-primary" disabled={busy || !phoneVerificationToken}>{busy ? "Submitting…" : "Submit seller application"} <ArrowRight size={16} /></button>}
            </div>
          </div>
          {draftRestored && <p className="seller-draft-note" role="status">Saved shop details were restored for this browser tab. Passwords, contact details, registration numbers, identity numbers, OTPs and uploaded files are never saved in the draft.</p>}
        </form>
      </section>
      <p className="seller-registration-footnote"><ShieldCheck size={16} /> Your seller application is reviewed before products can be published. New accounts must verify email; all seller accounts must complete mobile verification and KYC.</p>
      <div className="seller-registration-links"><Link href="/account">Already have an account? Sign in</Link><Link href="/seller-guide">Seller guide</Link><Link href="/seller-policies">Seller policies</Link></div>
    </div>
  </main>;
}
