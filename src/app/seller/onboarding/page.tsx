"use client";

import { FormEvent, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import "../../seller-registration-responsive.css";
import {
  ArrowLeft, ArrowRight, Building2, Check, CircleAlert, Clock3, Eye, EyeOff,
  LockKeyhole, Mail, Phone, ShieldCheck, UploadCloud, UserRound, Wallet,
} from "lucide-react";

type OwnershipType = "individual" | "company";
type BusinessType = "retail" | "wholesale" | "suppliers" | "manufacturers";
type ReferralSource = "facebook" | "tiktok" | "instagram" | "google" | "friend" | "whatsapp" | "advertisement" | "radio" | "television" | "influencer" | "event" | "other";
type PayoutMethod = "mobile_money" | "bank" | "later";
type PaystackBankOption = { name: string; code: string };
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
  whatsappPhone: string;
  whatsappSameAsPhone: boolean;
  referralOther: string;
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
  payoutMethod: PayoutMethod;
  payoutProvider: string;
  payoutBankName: string;
  payoutBankCode: string;
  payoutAccountHolderName: string;
  payoutAccountNumber: string;
};
type Files = { cardFront: File | null; cardBack: File | null; passportPhoto: File | null; companyDocument: File | null };

const LEGAL_VERSION = "2026-11-07";
const DRAFT_KEY = "kejetia-seller-registration-draft-v1";
const STEPS = [
  { title: "Personal Details", description: "Tell us about yourself. These details will be used to verify your identity." },
  { title: "Verify Contact", description: "Confirm your email address and Ghana phone number with one-time passwords (OTP)." },
  { title: "Business Details", description: "Create your secure account and add your shop information." },
  { title: "Optional Identity Verification", description: "Verify your identity now or complete this step later after registration." },
  { title: "Eligibility Consent", description: "Confirm your eligibility and review the vendor policies." },
  { title: "Payout Setup", description: "Choose where your eligible vendor earnings should be sent. You can configure this later." },
  { title: "Review & Submit", description: "Review your vendor registration details before submitting your application." },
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
  whatsappPhone: "",
  whatsappSameAsPhone: false,
  referralOther: "",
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
  payoutMethod: "later",
  payoutProvider: "MTN Mobile Money",
  payoutBankName: "",
  payoutBankCode: "",
  payoutAccountHolderName: "",
  payoutAccountNumber: "",
};

function normalizeGhanaMobile(value: string) {
  return /^\+233\d{9}$/.test(value) ? value : "";
}

function formatGhanaMobileInput(value: string) {
  const trimmed = value.trim();
  const digits = trimmed.replace(/\D/g, "");
  // Preserve every digit the user entered. Never turn an overlong paste into
  // a valid-looking number by silently truncating it; the input pattern and
  // server validation must reject anything other than +233 followed by 9 digits.
  if (trimmed.startsWith("+") || digits.startsWith("233")) return "+" + digits;
  return digits;
}

function isAdultDate(value: string) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const date = new Date(value + "T00:00:00.000Z");
  if (Number.isNaN(date.getTime()) || date.toISOString().slice(0, 10) !== value) return false;
  const now = new Date();
  let age = now.getUTCFullYear() - date.getUTCFullYear();
  if (now.getUTCMonth() < date.getUTCMonth() || (now.getUTCMonth() === date.getUTCMonth() && now.getUTCDate() < date.getUTCDate())) age--;
  return age >= 21 && date < new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()));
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
    referralOther: form.referralOther,
  };
}

export default function SellerRegistrationPage() {
  const [form, setForm] = useState<SellerForm>(INITIAL_FORM);
  const [shopGps, setShopGps] = useState<{ latitude: number; longitude: number; accuracy: number; capturedAt: string } | null>(null);
  const [gpsBusy, setGpsBusy] = useState(false);
  const [files, setFiles] = useState<Files>({ cardFront: null, cardBack: null, passportPhoto: null, companyDocument: null });
  const [existingIdentityDocuments, setExistingIdentityDocuments] = useState({ cardFront: false, cardBack: false, passportPhoto: false, companyDocument: false });
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);
  const [step, setStep] = useState(0);
  const [authState, setAuthState] = useState<"checking" | "guest" | "existing" | "blocked">("checking");
  const [accountUser, setAccountUser] = useState<AccountUser | null>(null);
  const [emailChallengeId, setEmailChallengeId] = useState("");
  const [emailCode, setEmailCode] = useState("");
  const [emailVerificationToken, setEmailVerificationToken] = useState("");
  const [emailOtpMessage, setEmailOtpMessage] = useState("");
  const [phoneChallengeId, setPhoneChallengeId] = useState("");
  const [phoneCode, setPhoneCode] = useState("");
  const [phoneVerificationToken, setPhoneVerificationToken] = useState("");
  const [profilePhoneVerified, setProfilePhoneVerified] = useState(false);
  const [otpBusy, setOtpBusy] = useState(false);
  const [otpMessage, setOtpMessage] = useState("");
  const [saveDraft, setSaveDraft] = useState(false);
  const [draftRestored, setDraftRestored] = useState(false);
  const [sellerConsent, setSellerConsent] = useState(false);
  const [verifyIdentityNow, setVerifyIdentityNow] = useState(false);
  const [legalConsent, setLegalConsent] = useState(false);
  const [ageEligibilityConsent, setAgeEligibilityConsent] = useState(false);
  const [busy, setBusy] = useState(false);
  const [paystackBanks, setPaystackBanks] = useState<PaystackBankOption[]>([]);
  const [banksLoading, setBanksLoading] = useState(false);
  const [banksMessage, setBanksMessage] = useState("");
  const [message, setMessage] = useState("");
  const [uploadProgress, setUploadProgress] = useState("");
  const formRef = useRef<HTMLFormElement | null>(null);

  const isExistingAccount = authState === "existing" && Boolean(accountUser);
  const sellerStatus = String(accountUser?.sellerStatus || "not_applied").toLowerCase();
  const stepPercent = Math.round((step / (STEPS.length - 1)) * 100);
  const passwordChecks = useMemo(() => [
    { label: "8–128 characters", ok: password.length >= 8 && password.length <= 128 },
    { label: "An uppercase letter", ok: /[A-Z]/.test(password) },
    { label: "A lowercase letter", ok: /[a-z]/.test(password) },
    { label: "A number", ok: /\d/.test(password) },
    { label: "A special character", ok: /[^A-Za-z0-9]/.test(password) },
  ], [password]);
  const passwordValid = passwordChecks.every((item) => item.ok);
  const maxBirthDate = new Date(Date.UTC(new Date().getUTCFullYear() - 21, new Date().getUTCMonth(), new Date().getUTCDate())).toISOString().slice(0, 10);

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
        // Existing or partially uploaded identity documents must not silently opt an applicant into KYC.
        // Vendors can explicitly choose identity verification; skipping it must remain a valid path.
        setVerifyIdentityNow(false);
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
          referralOther: profileData.referralOther || current.referralOther,
          whatsappPhone: profileData.whatsappPhone || current.whatsappPhone,
          whatsappSameAsPhone: profileData.whatsappSameAsPhone === true,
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

  useEffect(() => {
    if (step !== 5 || form.payoutMethod !== "bank") return;
    let active = true;
    setBanksLoading(true);
    setBanksMessage("");
    fetch("/api/payments/paystack/banks", { cache: "no-store", credentials: "same-origin" })
      .then(async (response) => {
        const data = await response.json().catch(() => ({}));
        if (!response.ok || !Array.isArray(data.banks)) throw new Error(data.error || "The bank list is unavailable.");
        if (active) {
          setPaystackBanks(data.banks.filter((bank: unknown): bank is PaystackBankOption => Boolean(bank && typeof bank === "object" && typeof (bank as PaystackBankOption).name === "string" && typeof (bank as PaystackBankOption).code === "string")));
          setBanksMessage("");
        }
      })
      .catch((error: unknown) => { if (active) setBanksMessage(error instanceof Error ? error.message : "Could not load supported banks."); })
      .finally(() => { if (active) setBanksLoading(false); });
    return () => { active = false; };
  }, [step, form.payoutMethod]);

  function captureShopGps() {
    setMessage("");
    if (!("geolocation" in navigator)) {
      setMessage("This browser does not support GPS location. Use a supported browser and try again.");
      return;
    }
    setGpsBusy(true);
    setShopGps(null);
    navigator.geolocation.getCurrentPosition(
      (position) => {
        const { latitude, longitude, accuracy } = position.coords;
        if (!Number.isFinite(latitude) || !Number.isFinite(longitude) || !Number.isFinite(accuracy) || accuracy <= 0) {
          setMessage("Your device returned an invalid GPS reading. Please try again outdoors or near a window.");
          setGpsBusy(false);
          return;
        }
        setShopGps({ latitude, longitude, accuracy, capturedAt: new Date(position.timestamp || Date.now()).toISOString() });
        setGpsBusy(false);
        setMessage("GPS coordinates captured. The server will check the location during submission.");
      },
      (error) => {
        setGpsBusy(false);
        setMessage(error.code === error.PERMISSION_DENIED
          ? "Location permission was denied. Allow location access in your browser settings and try again."
          : "Could not obtain a reliable GPS location. Enable device location services and try again.");
      },
      { enableHighAccuracy: true, timeout: 20000, maximumAge: 0 }
    );
  }

  function update<K extends keyof SellerForm>(key: K, value: SellerForm[K]) {
    setForm((current) => ({ ...current, [key]: value }));
  }

  function changePhone(value: string) {
    if (phoneVerificationToken) return;
    setForm((current) => ({ ...current, phone: value }));
    setProfilePhoneVerified(false);
    setPhoneVerificationToken("");
    setPhoneChallengeId("");
    setPhoneCode("");
    setOtpMessage(value ? "Verify this mobile number before continuing." : "");
  }

  function changeEmail(value: string) {
    if (emailVerificationToken) return;
    setForm((current) => ({ ...current, email: value }));
    setEmailVerificationToken("");
    setEmailChallengeId("");
    setEmailCode("");
    setEmailOtpMessage(value ? "Verify this email address before continuing." : "");
    setProfilePhoneVerified(false);
    setPhoneVerificationToken("");
    setPhoneChallengeId("");
    setPhoneCode("");
    setOtpMessage(value ? "Verify this mobile number after your email is verified." : "");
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

  async function requestEmailCode() {
    setMessage("");
    setEmailOtpMessage("");
    const email = form.email.trim().toLowerCase();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      setEmailOtpMessage("Enter a valid email address before requesting a verification code.");
      return;
    }
    setOtpBusy(true);
    try {
      const response = await fetch("/api/seller/email-verification/request", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "same-origin",
        cache: "no-store",
        body: JSON.stringify({ email, firstName: form.firstName.trim() }),
      });
      const data = await response.json().catch(() => ({}));
      if (!response.ok) {
        setEmailOtpMessage(data.error || "Could not send the email verification code.");
        return;
      }
      setEmailChallengeId(String(data.challengeId || ""));
      setEmailVerificationToken("");
      setEmailOtpMessage(data.message || "Email verification code sent. It expires in 10 minutes.");
    } catch {
      setEmailOtpMessage("We could not reach the email verification service. Try again.");
    } finally {
      setOtpBusy(false);
    }
  }

  async function verifyEmailCode() {
    if (!emailChallengeId) {
      setEmailOtpMessage("Request an email verification code first.");
      return;
    }
    if (!/^\d{6}$/.test(emailCode.trim())) {
      setEmailOtpMessage("Enter the six-digit code sent to your email address.");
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

  async function requestPhoneCode() {
    setMessage("");
    setOtpMessage("");
    if (!emailVerificationToken || !emailChallengeId) {
      setOtpMessage("Verify your email address before requesting a mobile verification code.");
      return;
    }
    const phone = normalizeGhanaMobile(form.phone);
    if (!phone) {
      setOtpMessage("Enter a phone number in the exact format +233xxxxxxxxx.");
      return;
    }
    if (!form.email.trim() || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(form.email.trim())) {
      setOtpMessage("Enter a valid email address before verifying your mobile number.");
      return;
    }
    if (form.phone !== phone) setForm((current) => ({ ...current, phone: formatGhanaMobileInput(current.phone) }));
    setOtpBusy(true);
    try {
      const response = await fetch("/api/seller/phone-verification/request", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "same-origin",
        cache: "no-store",
        body: JSON.stringify({
          email: form.email.trim().toLowerCase(),
          phone,
          emailVerificationChallengeId: emailChallengeId,
          emailVerificationToken,
        }),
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
      if (isExistingAccount && accountUser?.role === "seller" && sellerStatus === "pending") {
        setProfilePhoneVerified(true);
      }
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
        setOtpMessage("Enter a valid Ghana mobile number.");
        setMessage("Check the mobile number before continuing.");
        return false;
      }
      if (!phoneVerificationToken) {
        setOtpMessage("Verify your mobile number before continuing.");
        setMessage("Mobile verification is required for vendor registration.");
        return false;
      }
    }
    if (step === 2) {
      if (!form.whatsappSameAsPhone && !normalizeGhanaMobile(form.whatsappPhone)) {
        setMessage("Enter a valid WhatsApp number in the format +233xxxxxxxxx, or select the option to use your phone number for both.");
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
      setMessage("Confirm you are at least 21 years old, consent to vendor verification and accept the platform agreements.");
      return false;
    }
    if (step === 5 && form.payoutMethod === "bank") {
      if (banksLoading || banksMessage) {
        setMessage(banksMessage || "Wait for Paystack's current Ghana bank list to finish loading, or choose another payout method.");
        return false;
      }
      if (!paystackBanks.some((bank) => bank.code === form.payoutBankCode && bank.name === form.payoutBankName)) {
        setMessage("Choose a bank from Paystack's current supported Ghana bank list.");
        return false;
      }
      if (form.payoutAccountHolderName.trim().length < 2 || !/^[a-zA-Z0-9][a-zA-Z0-9 -]{3,33}$/.test(form.payoutAccountNumber.trim())) {
        setMessage("Enter the account holder name and a valid bank account number.");
        return false;
      }
    }
    if (step === 5 && form.payoutMethod === "mobile_money") {
      if (!["MTN Mobile Money", "Telecel Cash", "AT Money"].includes(form.payoutProvider) || !normalizeGhanaMobile(form.payoutAccountNumber)) {
        setMessage("Choose a supported mobile-money network and enter a valid Ghana mobile number.");
        return false;
      }
      if (form.payoutAccountHolderName.trim().length < 2) {
        setMessage("Enter the name registered to the mobile-money account.");
        return false;
      }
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
    setMessage("");
    setUploadProgress("");
    try {
      if (isExistingAccount) {
        if (verifyIdentityNow) {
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
        }
        if (form.ownershipType === "company" && files.companyDocument) {
          setUploadProgress("Uploading company registration document…");
          await uploadExistingAccountFile(files.companyDocument, "business-document");
        }

        setUploadProgress("Submitting vendor application…");
        const response = await fetch("/api/seller/onboard", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          credentials: "same-origin",
          cache: "no-store",
          body: JSON.stringify({
            legalFirstName: form.firstName,
            legalSurname: form.surname,
            dateOfBirth: form.dateOfBirth,
            verifyIdentityNow,
            ...(verifyIdentityNow ? { ghanaCardNumber: form.ghanaCardNumber.trim().toUpperCase() } : {}),
            phone: formatGhanaMobileInput(form.phone),
            phoneVerificationChallengeId: phoneChallengeId,
            phoneVerificationToken,
            emailVerificationChallengeId: emailChallengeId,
            emailVerificationToken,
            ageEligibilityConsent,
            ghanaPostGpsAddress: form.ghanaPostGpsAddress,
            townCity: form.townCity,
            shopGps,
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
            referralOther: form.referralSource === "other" ? form.referralOther.trim() : "",
            whatsappPhone: form.whatsappSameAsPhone ? formatGhanaMobileInput(form.phone) : formatGhanaMobileInput(form.whatsappPhone),
            whatsappSameAsPhone: form.whatsappSameAsPhone,
            consent: verifyIdentityNow ? sellerConsent : false,
            legalConsent,
            legalVersion: LEGAL_VERSION,
            payoutMethod: form.payoutMethod,
            payoutProvider: form.payoutProvider,
            payoutBankName: form.payoutBankName,
            payoutBankCode: form.payoutBankCode,
            payoutAccountHolderName: form.payoutAccountHolderName,
            payoutAccountNumber: form.payoutAccountNumber,
          }),
        });
        const data = await response.json().catch(() => ({}));
        if (!response.ok) throw new Error(data.error || "Unable to submit your vendor application.");
        try { window.sessionStorage.removeItem(DRAFT_KEY); } catch { /* Ignore unavailable session storage. */ }
        setUploadProgress("");
        window.location.assign("/seller/registration-complete?shop=" + encodeURIComponent(form.storeName.trim()));
        return;
      }

      const payload = new FormData();
      const values: Record<string, string> = {
        firstName: form.firstName.trim(),
        surname: form.surname.trim(),
        email: form.email.trim().toLowerCase(),
        phone: formatGhanaMobileInput(form.phone),
        password,
        accountType: "seller",
        ownershipType: form.ownershipType,
        companyName: form.companyName.trim(),
        businessType: form.businessType,
        dateOfBirth: form.dateOfBirth,
        verifyIdentityNow: String(verifyIdentityNow),
        ghanaCardNumber: verifyIdentityNow ? form.ghanaCardNumber.trim().toUpperCase() : "",
        phoneVerificationChallengeId: phoneChallengeId,
        phoneVerificationToken,
        emailVerificationChallengeId: emailChallengeId,
        emailVerificationToken,
        ageEligibilityConsent: String(ageEligibilityConsent),
        sellerConsent: String(verifyIdentityNow && sellerConsent),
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
        referralOther: form.referralSource === "other" ? form.referralOther.trim() : "",
        whatsappPhone: form.whatsappSameAsPhone ? formatGhanaMobileInput(form.phone) : formatGhanaMobileInput(form.whatsappPhone),
        whatsappSameAsPhone: String(form.whatsappSameAsPhone),
        shopGps: JSON.stringify(shopGps),
        payoutMethod: form.payoutMethod,
        payoutProvider: form.payoutProvider,
        payoutBankName: form.payoutBankName,
        payoutBankCode: form.payoutBankCode,
        payoutAccountHolderName: form.payoutAccountHolderName,
        payoutAccountNumber: form.payoutAccountNumber,
      };
      for (const [key, value] of Object.entries(values)) payload.append(key, value);
      if (verifyIdentityNow) {
        if (files.cardFront) payload.append("ghanaCardFront", files.cardFront);
        if (files.cardBack) payload.append("ghanaCardBack", files.cardBack);
        if (files.passportPhoto) payload.append("passportPhoto", files.passportPhoto);
      }
      if (form.ownershipType === "company" && files.companyDocument) payload.append("businessDocuments", files.companyDocument);

      setUploadProgress("Creating your vendor account and securely saving documents…");
      const response = await fetch("/api/auth/signup", {
        method: "POST",
        credentials: "same-origin",
        cache: "no-store",
        body: payload,
      });
      const data = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(data.error || "Unable to create your vendor account.");
      try { window.sessionStorage.removeItem(DRAFT_KEY); } catch { /* Ignore unavailable session storage. */ }
      if (data.requiresEmailVerification === true) {
        throw new Error("Email verification must be completed on page 2 before vendor registration can finish. Restart registration and verify your email first.");
      }
      setUploadProgress("");
      window.location.assign("/seller/registration-complete?shop=" + encodeURIComponent(form.storeName.trim()));
      return;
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
      <p className="muted">You do not need to register again. You can track your status in Vendor Centre. If your application was submitted before mobile verification was introduced, verify the number on your application below.</p>
      <div className="form-stack">
        <label className="field-label">Account email address
          <input type="email" value={form.email} autoComplete="email" readOnly required />
        </label>
        <div className="seller-phone-verification">
          <h3>Verify your account email</h3>
          <p className="muted">Email verification is required before a pending vendor account can pass the approval checks.</p>
          <button type="button" className="button button-soft" onClick={() => void requestEmailCode()} disabled={otpBusy || !form.email || Boolean(emailVerificationToken)}>{otpBusy ? "Sending…" : emailVerificationToken ? "Email verified" : emailChallengeId ? "Resend email code" : "Send email verification code"}</button>
          {emailChallengeId && !emailVerificationToken && <div className="form-grid">
            <label className="field-label">Email verification code
              <input value={emailCode} onChange={(event) => setEmailCode(event.target.value.replace(/\D/g, "").slice(0, 6))} inputMode="numeric" autoComplete="one-time-code" pattern="[0-9]{6}" maxLength={6} placeholder="000000" required />
            </label>
            <div className="seller-code-actions"><button type="button" className="button button-primary" onClick={() => void verifyEmailCode()} disabled={otpBusy}>{otpBusy ? "Checking…" : "Verify email"}</button></div>
          </div>}
          {emailOtpMessage && <p className={emailVerificationToken ? "form-message is-success" : "form-message"} role="status" aria-live="polite">{emailOtpMessage}</p>}
          {emailVerificationToken && <p className="seller-verified-line"><Check size={16} /> Email address verified.</p>}
        </div>
        {profilePhoneVerified ? <p className="seller-verified-line"><Check size={16} /> A verified mobile number is already recorded for your application.</p> : <div className="seller-phone-verification">
          <h3>Verify your Ghana mobile number</h3>
          <label className="field-label">Vendor mobile number
            <input type="tel" value={formatGhanaMobileInput(form.phone)} onChange={(event) => changePhone(formatGhanaMobileInput(event.target.value))} autoComplete="tel" inputMode="tel" pattern="[+]233[0-9]{9}" minLength={13} maxLength={13} placeholder="+233xxxxxxxxx" required readOnly={Boolean(phoneVerificationToken)} />
          </label>
          <small className="muted">Enter exactly 13 characters: +233 followed by nine digits. No carrier-prefix restriction is applied.</small>
          <button type="button" className="button button-soft" onClick={() => void requestPhoneCode()} disabled={otpBusy || !form.phone || !emailVerificationToken || Boolean(phoneVerificationToken)}>{otpBusy ? "Sending…" : phoneVerificationToken ? "Phone verified" : phoneChallengeId ? "Resend SMS code" : "Send SMS verification code"}</button>
          {phoneChallengeId && !phoneVerificationToken && <div className="form-grid">
            <label className="field-label">SMS verification code
              <input value={phoneCode} onChange={(event) => setPhoneCode(event.target.value.replace(/\D/g, "").slice(0, 6))} inputMode="numeric" autoComplete="one-time-code" pattern="[0-9]{6}" maxLength={6} placeholder="000000" required />
            </label>
            <div className="seller-code-actions"><button type="button" className="button button-primary" onClick={() => void verifyPhoneCode()} disabled={otpBusy}>{otpBusy ? "Checking…" : "Verify phone"}</button></div>
          </div>}
          {otpMessage && <p className={phoneVerificationToken ? "form-message is-success" : "form-message"} role="status" aria-live="polite">{otpMessage}</p>}
        </div>}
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
            <span className="seller-step-icon">{step === 0 ? <UserRound /> : step === 1 ? <Mail /> : step === 2 ? <Building2 /> : step === 3 || step === 4 ? <ShieldCheck /> : step === 5 ? <Wallet /> : <Check />}</span>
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
            <div className="seller-phone-verification">
              <div><h3>Verify your email address</h3><p className="muted">Enter the six-digit code sent to your email. It expires in 10 minutes.</p></div>
              <button type="button" className="button button-soft" onClick={() => void requestEmailCode()} disabled={otpBusy || !form.email || Boolean(emailVerificationToken)}>{otpBusy ? "Sending…" : emailVerificationToken ? "Email verified" : emailChallengeId ? "Resend email code" : "Send email verification code"}</button>
              {emailChallengeId && !emailVerificationToken && <div className="form-grid">
                <label className="field-label">Email verification code
                  <input value={emailCode} onChange={(event) => setEmailCode(event.target.value.replace(/\D/g, "").slice(0, 6))} inputMode="numeric" autoComplete="one-time-code" pattern="[0-9]{6}" maxLength={6} placeholder="000000" required />
                </label>
                <div className="seller-code-actions"><button type="button" className="button button-primary" onClick={() => void verifyEmailCode()} disabled={otpBusy}>{otpBusy ? "Checking…" : "Verify email"}</button></div>
              </div>}
              {emailOtpMessage && <p className={emailVerificationToken ? "form-message is-success" : "form-message"} role="status" aria-live="polite">{emailOtpMessage}</p>}
              {emailVerificationToken && <p className="seller-verified-line"><Check size={16} /> Email address verified and locked.</p>}
            </div>
            <label className="field-label"><span><Phone size={15} /> Ghana Phone number <strong>Required</strong></span>
              <input type="tel" value={formatGhanaMobileInput(form.phone)} onChange={(event) => changePhone(formatGhanaMobileInput(event.target.value))} autoComplete="tel" inputMode="tel" pattern="[+]233[0-9]{9}" minLength={13} maxLength={13} placeholder="+233xxxxxxxxx" aria-describedby="seller-phone-help" required readOnly={Boolean(phoneVerificationToken)} />
              <small id="seller-phone-help" className="muted">Enter only the international format +233xxxxxxxxx. You cannot change it after verification.</small>
            </label>
            <div className="seller-phone-verification">
              <div><h3>Verify your phone number</h3><p className="muted">Enter the six-digit SMS code sent to {normalizeGhanaMobile(form.phone) || "your mobile number"}. It expires in 10 minutes.</p></div>
              <button type="button" className="button button-soft" onClick={() => void requestPhoneCode()} disabled={otpBusy || !form.phone || !emailVerificationToken || Boolean(phoneVerificationToken)}>{otpBusy ? "Sending…" : phoneVerificationToken ? "Phone verified" : phoneChallengeId ? "Resend SMS code" : "Send SMS verification code"}</button>
              {phoneChallengeId && !phoneVerificationToken && <div className="form-grid">
                <label className="field-label">SMS verification code
                  <input value={phoneCode} onChange={(event) => setPhoneCode(event.target.value.replace(/\D/g, "").slice(0, 6))} inputMode="numeric" autoComplete="one-time-code" pattern="[0-9]{6}" maxLength={6} placeholder="000000" required />
                </label>
                <div className="seller-code-actions"><button type="button" className="button button-primary" onClick={() => void verifyPhoneCode()} disabled={otpBusy}>{otpBusy ? "Checking…" : "Verify phone"}</button></div>
              </div>}
              {otpMessage && <p className={phoneVerificationToken ? "form-message is-success" : "form-message"} role="status" aria-live="polite">{otpMessage}</p>}
              {phoneVerificationToken && <p className="seller-verified-line"><Check size={16} /> Phone number verified and locked.</p>}
            </div>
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
              <p className="muted">Choose the number customers should use to call you and the number they should use to contact you on WhatsApp. Your verified account number remains the phone-call contact unless you choose a different WhatsApp number.</p>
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
                  required
                  aria-describedby="seller-whatsapp-help"
                />
                <small id="seller-whatsapp-help" className="muted">Enter +233 followed by nine digits. This number can be different from your phone-call contact.</small>
              </label>}
            </section>
            <h3>Shop and dispatch location</h3>
            <p className="muted">Enter your shop address and dispatch location. GPS verification is optional and can provide an additional location check.</p>
            <div className="field-label">
              <button type="button" onClick={captureShopGps} disabled={gpsBusy || busy} className="secondary-button">
                {gpsBusy ? "Getting GPS location…" : shopGps ? "Capture GPS again" : "Verify shop location with GPS"}
              </button>
              {shopGps && (
                <button type="button" onClick={() => { setShopGps(null); setMessage("GPS cleared. You can continue using your declared shop address."); }} disabled={gpsBusy || busy} className="secondary-button">
                  Continue without GPS
                </button>
              )}
              {shopGps ? (
                <small className="muted">GPS captured (accuracy ±{Math.round(shopGps.accuracy)} m). Coordinates will be checked by the server; GPS alone does not prove shop ownership.</small>
              ) : (
                <small className="muted">Optional: capture GPS at the physical shop for an additional location check. You can continue without granting location permission.</small>
              )}
            </div>
            <div className="form-grid">
              <label className="field-label">Shop region <strong>Required</strong>
                <select value={form.region} onChange={(event) => update("region", event.target.value)} autoComplete="address-level1" required>
                  <option value="">Choose your shop region</option>
                  <option value="Ahafo">Ahafo Region</option>
                  <option value="Ashanti">Ashanti Region</option>
                  <option value="Bono">Bono Region</option>
                  <option value="Bono East">Bono East Region</option>
                  <option value="Central">Central Region</option>
                  <option value="Eastern">Eastern Region</option>
                  <option value="Greater Accra">Greater Accra Region</option>
                  <option value="North East">North East Region</option>
                  <option value="Northern">Northern Region</option>
                  <option value="Oti">Oti Region</option>
                  <option value="Savannah">Savannah Region</option>
                  <option value="Upper East">Upper East Region</option>
                  <option value="Upper West">Upper West Region</option>
                  <option value="Volta">Volta Region</option>
                  <option value="Western">Western Region</option>
                  <option value="Western North">Western North Region</option>
                </select>
                <small className="muted">Vendors can register from any of Ghana’s 16 regions.</small>
              </label>
              <label className="field-label">Town / city <strong>Required</strong>
                <input value={form.townCity} onChange={(event) => update("townCity", event.target.value)} autoComplete="address-level2" maxLength={100} required placeholder="Enter your town or city" />
              </label>
              <label className="field-label">Shop area / street address
                <input value={form.shopLocation} onChange={(event) => update("shopLocation", event.target.value)} autoComplete="street-address" maxLength={200} required placeholder="Market, street, shop number or landmark" />
              </label>
              <label className="field-label">GhanaPostGPS digital address <span className="muted">(optional)</span>
                <input value={form.ghanaPostGpsAddress} onChange={(event) => update("ghanaPostGpsAddress", event.target.value.toUpperCase())} maxLength={30} placeholder="e.g. GA-123-4567" />
              </label>
            </div>
            <label className="field-label">Stock / dispatch address <span className="muted">(optional)</span>
              <input value={form.dispatchLocation} onChange={(event) => update("dispatchLocation", event.target.value)} maxLength={200} placeholder="Dispatch address anywhere in Ghana (optional)" />
              <small className="muted">Use an address within your selected shop city.</small>
            </label>
            <label className="field-label">Where did you hear about Kejetia Online Mall? <span className="muted">(optional)</span>
              <select value={form.referralSource} onChange={(event) => update("referralSource", event.target.value as ReferralSource | "")}>
                <option value="">Choose a source</option><option value="facebook">Facebook</option><option value="tiktok">TikTok</option><option value="instagram">Instagram</option><option value="google">Google / another search engine</option><option value="friend">Friend or family referral</option><option value="whatsapp">WhatsApp</option><option value="advertisement">Online advertisement</option><option value="radio">Radio</option><option value="television">Television</option><option value="influencer">Influencer / content creator</option><option value="event">Event / community outreach</option><option value="other">Other</option>
              </select>
            </label>
            {form.referralSource === "other" && <label className="field-label">Please specify <strong>Required</strong><input value={form.referralOther} onChange={(event) => update("referralOther", event.target.value)} maxLength={160} required placeholder="Tell us where you heard about us" /></label>}
            <label className="legal-consent"><input type="checkbox" checked={form.publishStoreName} onChange={(event) => update("publishStoreName", event.target.checked)} /><span>Show my shop name on my product listings. If unchecked, the shop name will not be displayed publicly where this setting applies.</span></label>
          </section>}

          {step === 3 && <section className="form-stack" aria-label="Ghana Card verification and identity documents">
            <div className="seller-onboarding-kyc-panel" aria-label="Optional identity verification and business documents">
              <h3>Identity verification (optional)</h3>
              <p className="muted">You can complete vendor registration without a Ghana Card. Choose to verify now to submit your card for private review, or skip this and verify your identity later from your vendor account. A verified badge is never awarded just for skipping or uploading a document; the required review must be completed.</p>
              <label className="legal-consent">
                <input type="checkbox" checked={verifyIdentityNow} onChange={(event) => setVerifyIdentityNow(event.target.checked)} />
                <span>I&apos;d like to verify my identity now and request a verified badge after review.</span>
              </label>
              {verifyIdentityNow && <>
                <label className="field-label">Ghana Card number
                  <input value={form.ghanaCardNumber} onChange={(event) => update("ghanaCardNumber", event.target.value.toUpperCase())} pattern="GHA-[0-9]{9}-[0-9]" title="Use the format GHA-XXXXXXXXX-X" autoComplete="off" placeholder="GHA-XXXXXXXXX-X" required />
                </label>
                <div className="seller-document-grid">
                  <label className="seller-document-upload"><UploadCloud size={22} /><strong>Ghana Card — front</strong><span>{files.cardFront?.name || (isExistingAccount && existingIdentityDocuments.cardFront ? "Already on file" : "Choose JPG, PNG or WebP")}</span><input type="file" accept="image/jpeg,image/png,image/webp" onChange={(event) => chooseFile("cardFront", event.target.files?.[0] || null)} required={!files.cardFront && !(isExistingAccount && existingIdentityDocuments.cardFront)} /><small>Required for verification · max 15 MB</small></label>
                  <label className="seller-document-upload"><UploadCloud size={22} /><strong>Ghana Card — back</strong><span>{files.cardBack?.name || (isExistingAccount && existingIdentityDocuments.cardBack ? "Already on file" : "Choose JPG, PNG or WebP")}</span><input type="file" accept="image/jpeg,image/png,image/webp" onChange={(event) => chooseFile("cardBack", event.target.files?.[0] || null)} required={!files.cardBack && !(isExistingAccount && existingIdentityDocuments.cardBack)} /><small>Required for verification · max 15 MB</small></label>
                  <label className="seller-document-upload"><UploadCloud size={22} /><strong>Passport-size photo</strong><span>{files.passportPhoto?.name || (isExistingAccount && existingIdentityDocuments.passportPhoto ? "Already on file" : "Choose a recent photo")}</span><input type="file" accept="image/jpeg,image/png,image/webp" onChange={(event) => chooseFile("passportPhoto", event.target.files?.[0] || null)} required={!files.passportPhoto && !(isExistingAccount && existingIdentityDocuments.passportPhoto)} /><small>Required for verification · max 15 MB</small></label>
                </div>
                <div className="seller-document-security"><LockKeyhole size={18} /><span>Documents stay private. The card front is checked for name and date-of-birth consistency; this is not an authenticity check.</span></div>
              </>}
              {form.ownershipType === "company" && <label className="seller-document-upload"><UploadCloud size={22} /><strong>Company registration document</strong><span>{files.companyDocument?.name || (isExistingAccount && existingIdentityDocuments.companyDocument ? "Already on file" : "Choose business certificate / registration record")}</span><input type="file" accept="image/jpeg,image/png,image/webp,application/pdf,.pdf" onChange={(event) => chooseFile("companyDocument", event.target.files?.[0] || null)} required={!files.companyDocument && !(isExistingAccount && existingIdentityDocuments.companyDocument)} /><small>Required for Company accounts · max 15 MB</small></label>}
            </div>
          </section>}

          {step === 4 && <section className="form-stack" aria-label="Eligibility consent and vendor policies">
            <section className="legal-consent-panel" aria-labelledby="seller-legal-heading">
              <h3 id="seller-legal-heading">Eligibility and consent</h3>
              <p className="muted">Review the documents below and confirm each statement to continue.</p>
              <ul className="legal-document-links">
                <li><Link href="/legal#terms" target="_blank">Terms and Conditions</Link></li>
                <li><Link href="/legal#seller-agreement" target="_blank">Vendor Agreement</Link></li>
                <li><Link href="/legal#refunds" target="_blank">Refunds, Returns and Cancellations</Link></li>
                <li><Link href="/legal#privacy" target="_blank">Privacy and Personal Data Policy</Link></li>
                <li><Link href="/legal#delivery" target="_blank">Delivery and Order Tracking Policy</Link></li>
                <li><Link href="/seller-policies" target="_blank">Vendor policies and guidelines</Link></li>
              </ul>
              <label className="legal-consent"><input type="checkbox" checked={ageEligibilityConsent} onChange={(event) => setAgeEligibilityConsent(event.target.checked)} required /><span>I confirm that I am at least 21 years old. Only applicants aged 21 or older are eligible to register as a Kejetia Online Mall vendor.</span></label>
              {verifyIdentityNow ? <label className="legal-consent"><input type="checkbox" checked={sellerConsent} onChange={(event) => setSellerConsent(event.target.checked)} required /><span>I consent to Kejetia Online Mall using Google Gemini AI to read the printed name and date of birth on my Ghana Card and compare them with the details I entered. If the image cannot be read or a service error occurs, I will be asked to upload it again or correct my details. This check does not prove that the card is genuine; my application may still require human review.</span></label> : <p className="muted">Identity verification is optional at sign-up. You can request it later from your vendor account; your badge status will remain unverified until review is complete.</p>}
              <label className="legal-consent"><input type="checkbox" checked={legalConsent} onChange={(event) => setLegalConsent(event.target.checked)} required /><span>I confirm that I have read and agree to the applicable terms, Seller Agreement, policies and Privacy Notice. Kejetia Online Mall will record this acceptance and policy version.</span></label>
            </section>
          </section>}


          {step === 5 && <section className="form-stack" aria-label="Seller payout setup">
            <section className="seller-review-panel">
              <h3>Where should we send your sales earnings?</h3>
              <p className="muted">This is for vendor proceeds, not payment of Kejetia Online Mall fees. You can change the destination later in Vendor Centre. Your destination is saved encrypted and remains unavailable for payouts until your vendor account and payout destination are verified.</p>
              <label className="field-label">Preferred payout method
                <select value={form.payoutMethod} onChange={(event) => {
                  const payoutMethod = event.target.value as PayoutMethod;
                  setForm((current) => ({
                    ...current,
                    payoutMethod,
                    payoutAccountNumber: "",
                    payoutAccountHolderName: "",
                    payoutBankCode: payoutMethod === "bank" ? current.payoutBankCode : "",
                    payoutBankName: payoutMethod === "bank" ? current.payoutBankName : "",
                  }));
                }}>
                  <option value="later">I’ll set this up later</option>
                  <option value="mobile_money">Mobile money</option>
                  <option value="bank">Bank transfer (Paystack-supported banks)</option>
                </select>
              </label>
              {form.payoutMethod === "mobile_money" && <label className="field-label">Mobile-money network
                <select value={form.payoutProvider} onChange={(event) => update("payoutProvider", event.target.value)}>
                  <option value="MTN Mobile Money">MTN Mobile Money</option><option value="Telecel Cash">Telecel Cash</option><option value="AT Money">AT Money</option>
                </select>
              </label>}
              {form.payoutMethod === "bank" && <label className="field-label">Supported bank
                <select value={form.payoutBankCode} onChange={(event) => {
                  const bank = paystackBanks.find((item) => item.code === event.target.value);
                  setForm((current) => ({ ...current, payoutBankCode: bank?.code || "", payoutBankName: bank?.name || "" }));
                }} required disabled={banksLoading || Boolean(banksMessage) || paystackBanks.length === 0}>
                  <option value="">{banksLoading ? "Loading supported banks…" : banksMessage ? "Bank list unavailable" : "Select your bank"}</option>
                  {paystackBanks.map((bank) => <option key={bank.code} value={bank.code}>{bank.name}</option>)}
                </select>
                {banksMessage && <small className="form-message" role="status">{banksMessage}</small>}
                {!banksMessage && <small className="muted">This list is retrieved from Paystack’s current Ghana bank directory.</small>}
              </label>}
              {form.payoutMethod !== "later" && <>
                <label className="field-label">Account holder name
                  <input value={form.payoutAccountHolderName} onChange={(event) => update("payoutAccountHolderName", event.target.value)} maxLength={120} autoComplete="name" required />
                </label>
                <label className="field-label">{form.payoutMethod === "bank" ? "Bank account number" : "Mobile-money number"}
                  <input value={form.payoutMethod === "mobile_money" ? formatGhanaMobileInput(form.payoutAccountNumber) : form.payoutAccountNumber} onChange={(event) => {
                    const value = event.target.value;
                    update("payoutAccountNumber", form.payoutMethod === "mobile_money" ? formatGhanaMobileInput(value) : value.slice(0, 40));
                  }} pattern={form.payoutMethod === "mobile_money" ? "[+]233[0-9]{9}" : undefined} minLength={form.payoutMethod === "mobile_money" ? 13 : undefined} maxLength={form.payoutMethod === "mobile_money" ? undefined : 40} placeholder={form.payoutMethod === "mobile_money" ? "+233xxxxxxxxx" : "Bank account number"} autoComplete="off" required />
                </label>
              </>}
              {form.payoutMethod === "later" && <p className="muted">You can register your bank or mobile-money destination after seller approval. No payout details are required now.</p>}
              <div className="seller-document-security"><LockKeyhole size={18} /><span>Account details are encrypted on the server. Kejetia never asks for your bank PIN, mobile-money PIN or OTP.</span></div>
            </section>
          </section>}

          {step === 6 && <section className="form-stack seller-registration-review" aria-label="Review and submit vendor registration">
            <div className="seller-onboarding-policy-note">Please check your details carefully before submitting. Your personal information and identity documents are used for vendor verification and are not displayed publicly.</div>
            <section className="seller-review-panel">
              <h3>Personal Details</h3>
              <dl>
                <div><dt>First name</dt><dd>{form.firstName || "Not provided"}</dd></div>
                <div><dt>Surname</dt><dd>{form.surname || "Not provided"}</dd></div>
                <div><dt>Date of birth</dt><dd>{form.dateOfBirth || "Not provided"}</dd></div>
              </dl>
            </section>
            <section className="seller-review-panel">
              <h3>Verified Contact</h3>
              <dl>
                <div><dt>Email address</dt><dd>{form.email || "Not provided"} {emailVerificationToken && <span className="seller-verified-line"><Check size={14} /> Verified</span>}</dd></div>
                <div><dt>Ghana phone number</dt><dd>{normalizeGhanaMobile(form.phone) || form.phone || "Not provided"} {phoneVerificationToken && <span className="seller-verified-line"><Check size={14} /> Verified</span>}</dd></div>
              </dl>
            </section>
            <section className="seller-review-panel">
              <h3>Business Details</h3>
              <dl>
                <div><dt>Shop name</dt><dd>{form.storeName || "Not provided"}</dd></div>
                <div><dt>Business type</dt><dd>{form.businessType}</dd></div>
                <div><dt>Shop location</dt><dd>{[form.townCity, form.region].filter(Boolean).join(", ") || form.shopLocation || "Not provided"}</dd></div>
                <div><dt>Dispatch location</dt><dd>{form.dispatchLocation || "Not provided"}</dd></div>
              </dl>
            </section>
            <section className="seller-review-panel">
              <h3>Payout preference</h3>
              <dl>
                <div><dt>Method</dt><dd>{form.payoutMethod === "later" ? "Set up later" : form.payoutMethod === "bank" ? "Bank transfer" : "Mobile money"}</dd></div>
                {form.payoutMethod === "bank" && <div><dt>Bank</dt><dd>{form.payoutBankName || "Not selected"}</dd></div>}
                {form.payoutMethod === "mobile_money" && <div><dt>Network</dt><dd>{form.payoutProvider}</dd></div>}
                {form.payoutMethod !== "later" && <><div><dt>Account holder</dt><dd>{form.payoutAccountHolderName || "Not provided"}</dd></div><div><dt>Destination</dt><dd>{form.payoutAccountNumber ? "Provided · will be masked after saving" : "Not provided"}</dd></div></>}
              </dl>
            </section>
            <section className="seller-review-panel">
              <h3>Verification and consent</h3>
              <p>{form.ghanaCardNumber ? "Ghana Card number entered" : "Ghana Card number missing"} · {files.cardFront || existingIdentityDocuments.cardFront ? "Front image ready" : "Front image missing"} · {files.cardBack || existingIdentityDocuments.cardBack ? "Back image ready" : "Back image missing"} · {files.passportPhoto || existingIdentityDocuments.passportPhoto ? "Photo ready" : "Photo missing"}</p>
              <p>{ageEligibilityConsent && sellerConsent && legalConsent ? "Eligibility and policy consent confirmed." : "Required consent is incomplete."}</p>
            </section>
          </section>}

          {message && <div className="form-message" role="alert" aria-live="assertive"><CircleAlert size={17} /> {message}</div>}
          {uploadProgress && <div className="seller-upload-progress" role="status" aria-live="polite"><Clock3 size={17} /> {uploadProgress}</div>}
          <div className="seller-wizard-footer">
            <button type="button" className="button button-soft" onClick={() => { setMessage(""); setStep((current) => Math.max(0, current - 1)); }} disabled={step === 0 || busy}><ArrowLeft size={16} /> Back</button>
            <div className="seller-wizard-footer-right">
              {step === 2 && <label className="seller-save-draft"><input type="checkbox" checked={saveDraft} onChange={(event) => {
                const enabled = event.target.checked;
                setSaveDraft(enabled);
                if (!enabled) { try { window.sessionStorage.removeItem(DRAFT_KEY); } catch { /* Ignore unavailable session storage. */ } }
              }} /> Save shop details in this tab</label>}
              {step < STEPS.length - 1
                ? <button type="submit" className="button button-primary" disabled={busy}>{"Continue"} <ArrowRight size={16} /></button>
                : <button type="submit" className="button button-primary" disabled={busy || !emailVerificationToken || !phoneVerificationToken}>{busy ? "Submitting…" : "Submit vendor application"} <ArrowRight size={16} /></button>}
            </div>
          </div>
          {draftRestored && <p className="seller-draft-note" role="status">Saved shop details were restored for this browser tab. Passwords, contact details, payout details, registration numbers, identity numbers, OTPs and uploaded files are never saved in the draft.</p>}
        </form>
      </section>
      <p className="seller-registration-footnote"><ShieldCheck size={16} /><span className="seller-registration-footnote-copy">Email and Ghana mobile OTPs are both required. Sellers must be at least 21 and have a physical shop anywhere in Ghana. Choose the correct region and enter your town or city. GPS verification is optional; when provided, it must verify a location in Ghana. Product publishing is available after seller approval.</span></p>
      <div className="seller-registration-links"><Link href="/account">Already have an account? Sign in</Link><Link href="/seller-guide">Vendor guide</Link><Link href="/seller-policies">Vendor policies</Link></div>
    </div>
  </main>;
}
