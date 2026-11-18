"use client";

import { ChangeEvent, FormEvent, useEffect, useRef, useState } from "react";
import MarketplaceImage from "@/components/MarketplaceImage";
import { prepareImageFileForUpload } from "@/lib/image-client";
import Link from "next/link";
import { canReviewAdvertising, canManageStaff } from "@/lib/role-permissions.mjs";
import { formatGhanaMobileInput, normalizeGhanaMobilePhone } from "@/lib/ghana-mobile";
import { Camera, Copy, Share2, LogIn, LogOut, ShoppingBag, ShieldCheck, Store, UserRound, Megaphone, Eye, EyeOff, CheckCircle2, Circle } from "lucide-react";

type User = { _id?: string; id?: string; firstName: string; surname: string; email?: string | null; phone?: string | null; role: string; staffPermissions?: string[]; sellerStatus?: string; advertiserAccount?: boolean; businessType?: string | null; profilePhotoUrl?: string | null };

type BusinessType = "retail" | "wholesale" | "suppliers" | "manufacturers";
type SellerDocuments = { cardFront: File | null; cardBack: File | null; passportPhoto: File | null };

export default function AccountPage() {
  const [mode, setMode] = useState<"signin" | "signup">("signin");
  const [form, setForm] = useState({ firstName: "", surname: "", identifier: "", email: "", phone: "", password: "", confirmPassword: "", dateOfBirth: "", ghanaCardNumber: "", businessType: "retail" as BusinessType, sellerConsent: false, legalConsent: false, ghanaPostGpsAddress: "", shopLocation: "", townCity: "", storeName: "", description: "", country: "Ghana", region: "", businessCertificateNumber: "" });
  const [signupAccountType] = useState<"buyer" | "seller">("buyer");
  const [sellerDetails, setSellerDetails] = useState({ ghanaCardNumber: "", ghanaPostGpsAddress: "", townCity: "", shopLocation: "", storeName: "", publishStoreName: false, description: "", region: "", businessType: "retail", businessCertificateNumber: "", sellerConsent: false });
  const [, setSellerDocuments] = useState<SellerDocuments>({ cardFront: null, cardBack: null, passportPhoto: null });
  const [user, setUser] = useState<User | null>(null);
  const [authLoading, setAuthLoading] = useState(true);
  const [message, setMessage] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);
  const [busy, setBusy] = useState(false);
  const [googleBusy, setGoogleBusy] = useState(false);
  const [contactVerificationBusy, setContactVerificationBusy] = useState(false);
  const [emailVerificationCode, setEmailVerificationCode] = useState("");
  const [phoneVerificationCode, setPhoneVerificationCode] = useState("");
  const [emailVerificationChallengeId, setEmailVerificationChallengeId] = useState("");
  const [emailVerificationToken, setEmailVerificationToken] = useState("");
  const [phoneVerificationChallengeId, setPhoneVerificationChallengeId] = useState("");
  const [phoneVerificationToken, setPhoneVerificationToken] = useState("");
  const [emailVerified, setEmailVerified] = useState(false);
  const [googleEmailVerified, setGoogleEmailVerified] = useState(false);
  const [phoneVerified, setPhoneVerified] = useState(false);
  const [photoBusy, setPhotoBusy] = useState(false);
  const [profileLinkMessage, setProfileLinkMessage] = useState("");
  const [pendingPhoto, setPendingPhoto] = useState<string | null>(null);
  const photoInput = useRef<HTMLInputElement>(null);
  const isValidSignupEmail = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(form.email.trim());
  const hasSignupPhone = form.phone.trim().length > 0;
  const isValidSignupPhone = !hasSignupPhone || normalizeGhanaMobilePhone(form.phone) !== null;
  const passwordRequirements = [
    { label: "8–128 characters", met: form.password.length >= 8 && form.password.length <= 128 },
    { label: "At least one uppercase letter (A–Z)", met: /[A-Z]/.test(form.password) },
    { label: "At least one lowercase letter (a–z)", met: /[a-z]/.test(form.password) },
    { label: "At least one number (0–9)", met: /[0-9]/.test(form.password) },
    { label: "At least one symbol (e.g. ! @ # $ %)", met: /[^A-Za-z0-9]/.test(form.password) }
  ];

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    if (params.get("google") === "mfa-required") {
      window.location.replace("/account/mfa");
      return;
    }
    if (params.get("accountType") === "seller" || params.get("continue") === "seller") {
      window.location.replace("/seller/onboarding");
      return;
    }
    if (params.get("mode") === "signup") {
      const requestedReturnTo = params.get("returnTo");
      const safeReturnTo = ["/cart", "/?saved=1", "/?notifications=1"].includes(requestedReturnTo || "") ? requestedReturnTo : null;
      window.location.replace(safeReturnTo ? `/signup?returnTo=${encodeURIComponent(safeReturnTo)}` : "/signup");
    }
  }, []);

  useEffect(() => {
    let active = true;
    let latestRequest = 0;

    async function refreshSession() {
      const requestId = ++latestRequest;
      setAuthLoading(true);
      try {
        const response = await fetch("/api/auth/me", {
          cache: "no-store",
          credentials: "same-origin",
        });
        const data = await response.json().catch(() => ({}));
        if (!active || requestId !== latestRequest) return;
        const authenticatedUser = response.ok && data.authenticated === true && data.user ? data.user : null;
        setUser(authenticatedUser);
        if (authenticatedUser && new URLSearchParams(window.location.search).get("continue") === "seller") {
          window.location.replace(authenticatedUser.role === "seller" ? "/seller" : "/seller/onboarding");
        }
      } catch {
        if (active && requestId === latestRequest) setUser(null);
      } finally {
        if (active && requestId === latestRequest) setAuthLoading(false);
      }
    }

    function handleVisibilityChange() {
      if (document.visibilityState === "visible") void refreshSession();
    }

    void refreshSession();
    window.addEventListener("focus", refreshSession);
    window.addEventListener("pageshow", refreshSession);
    document.addEventListener("visibilitychange", handleVisibilityChange);

    return () => {
      active = false;
      window.removeEventListener("focus", refreshSession);
      window.removeEventListener("pageshow", refreshSession);
      document.removeEventListener("visibilitychange", handleVisibilityChange);
    };
  }, []);

  async function syncGuestCart() {
    try {
      const raw = window.localStorage.getItem("kejetia-market-cart");
      const parsed: unknown = raw ? JSON.parse(raw) : {};
      if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) return;
      const guestCart = Object.fromEntries(Object.entries(parsed as Record<string, unknown>).filter(
        ([productId, quantity]) => /^[a-f\d]{24}$/i.test(productId) && Number.isInteger(quantity) && Number(quantity) > 0
      )) as Record<string, number>;
      const currentResponse = await fetch("/api/cart", { cache: "no-store", credentials: "same-origin" });
      const currentData = currentResponse.ok ? await currentResponse.json().catch(() => ({})) : {};
      const accountQuantities = new Map<string, number>(
        (Array.isArray(currentData.items) ? currentData.items : [])
          .filter((item: { productId?: unknown; quantity?: unknown }) => typeof item.productId === "string" && Number.isInteger(item.quantity) && Number(item.quantity) > 0)
          .map((item: { productId: string; quantity: number }): [string, number] => [item.productId, item.quantity])
      );
      const mergedCart = { ...guestCart };
      for (const [productId, quantity] of Object.entries(guestCart)) {
        const mergedQuantity = Math.max(quantity, accountQuantities.get(productId) || 0);
        const response = await fetch("/api/cart", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          credentials: "same-origin",
          body: JSON.stringify({ productId, quantity: mergedQuantity }),
        });
        if (!response.ok) {
          const data = await response.json().catch(() => ({}));
          setMessage(data.error || "Some cart items could not be synced. Your local cart is preserved.");
          continue;
        }
        mergedCart[productId] = mergedQuantity;
      }
      window.localStorage.setItem("kejetia-market-cart", JSON.stringify(mergedCart));
    } catch {
      setMessage("Could not sync cart items. Your local cart is preserved.");
    }
  }
  function selectSellerDocument(field: keyof SellerDocuments, event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0] || null;
    if (file && (file.size <= 0 || file.size > 15 * 1024 * 1024)) {
      event.target.value = "";
      setMessage("Each seller identity image must be smaller than 15 MB. Choose a smaller file and try again.");
      setSellerDocuments(current => ({ ...current, [field]: null }));
      return;
    }
    setSellerDocuments(current => ({ ...current, [field]: file }));
    setMessage("");
  }

  async function beginGoogleAuth() {
    if (mode === "signup" && !form.legalConsent) {
      setMessage("Accept the current Terms and Conditions before continuing with Google sign-up.");
      return;
    }
    setGoogleBusy(true);
    setMessage("");
    try {
      const response = await fetch("/api/auth/google/start", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "same-origin",
        cache: "no-store",
        body: JSON.stringify({ intent: mode, legalConsent: form.legalConsent, legalVersion: "2026-10-27" })
      });
      const data = await response.json().catch(() => ({}));
      if (!response.ok || typeof data.url !== "string" || !data.url.startsWith("https://accounts.google.com/")) {
        throw new Error(data.error || "Google sign-in is unavailable. Please use the standard sign-in form.");
      }
      window.location.assign(data.url);
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "Could not start Google sign-in.");
      setGoogleBusy(false);
    }
  }

  useEffect(() => {
    const result = new URLSearchParams(window.location.search).get("google");
    if (!result) return;
    if (result === "prefill") {
      setMode("signup");
      setMessage("Google verified your email identity. Complete the required email and mobile verification, date of birth, password, and terms to finish creating your account.");
      void fetch("/api/auth/google/pending", { cache: "no-store", credentials: "same-origin" })
        .then(async response => {
          const data = await response.json().catch(() => ({}));
          if (!response.ok) throw new Error(data.error || "Google sign-up session expired. Please try again.");
          setForm(current => ({ ...current, firstName: data.firstName || current.firstName, surname: data.surname || current.surname, email: data.email || current.email, identifier: data.email || current.identifier }));
          setGoogleEmailVerified(true);
          setEmailVerified(true);
          setMessage("Google verified your email. You can optionally verify a Ghana mobile number, then enter your date of birth, set a password, and accept the terms to finish creating your account.");
        })
        .catch(error => setMessage(error instanceof Error ? error.message : "Could not load Google sign-up details."));
    } else if (result === "success") {
      setMessage("You are signed in with Google.");
    } else if (result === "signup-required") {
      setMode("signup");
      setMessage("No existing Kejetia Market account is linked to this Google identity. Sign up with Google to create an account.");
    } else if (result === "account-exists") {
      setMode("signin");
      setMessage("An account already exists with this email, but it is not linked to Google. Sign in using your existing method; Google has not been linked automatically.");
    } else if (result === "verify-email") {
      setMessage("Verify your email through the existing account-verification process before signing in with Google.");
    } else if (result === "cancelled") {
      setMessage("Google sign-in was cancelled.");
    } else {
      setMessage("Google sign-in could not be completed. Please try again or use your existing sign-in method.");
    }
  }, []);

  async function requestEmailCode() {
    setContactVerificationBusy(true); setMessage("");
    try {
      const response = await fetch("/api/seller/email-verification/request", { method: "POST", headers: { "Content-Type": "application/json" }, credentials: "same-origin", cache: "no-store", body: JSON.stringify({ email: form.email.trim() }) });
      const data = await response.json().catch(() => ({}));
      if (!response.ok || typeof data.challengeId !== "string") throw new Error(data.error || "Could not send the email verification code.");
      setEmailVerificationChallengeId(data.challengeId); setEmailVerificationToken(""); setEmailVerificationCode(""); setEmailVerified(false); setMessage(data.message || "Email verification code sent.");
    } catch (error) { setMessage(error instanceof Error ? error.message : "Could not send the email verification code."); }
    finally { setContactVerificationBusy(false); }
  }

  async function verifyEmailCode() {
    setContactVerificationBusy(true); setMessage("");
    try {
      const response = await fetch("/api/seller/email-verification/verify", { method: "POST", headers: { "Content-Type": "application/json" }, credentials: "same-origin", cache: "no-store", body: JSON.stringify({ email: form.email.trim(), challengeId: emailVerificationChallengeId, code: emailVerificationCode }) });
      const data = await response.json().catch(() => ({}));
      if (!response.ok || data.verified !== true || typeof data.verificationToken !== "string") throw new Error(data.error || "Email verification failed.");
      setEmailVerificationToken(data.verificationToken); setEmailVerified(true); setPhoneVerified(false); setPhoneVerificationToken(""); setPhoneVerificationChallengeId(""); setMessage("Email address verified successfully.");
    } catch (error) { setMessage(error instanceof Error ? error.message : "Email verification failed."); }
    finally { setContactVerificationBusy(false); }
  }

  async function requestPhoneCode() {
    setContactVerificationBusy(true); setMessage("");
    try {
      const response = await fetch("/api/seller/phone-verification/request", { method: "POST", headers: { "Content-Type": "application/json" }, credentials: "same-origin", cache: "no-store", body: JSON.stringify({ email: form.email.trim(), phone: form.phone.trim(), emailVerificationChallengeId, emailVerificationToken }) });
      const data = await response.json().catch(() => ({}));
      if (!response.ok || typeof data.challengeId !== "string") throw new Error(data.error || "Could not send the mobile verification code.");
      setPhoneVerificationChallengeId(data.challengeId); setPhoneVerificationToken(""); setPhoneVerificationCode(""); setPhoneVerified(false); setMessage(data.message || "Mobile verification code sent.");
    } catch (error) { setMessage(error instanceof Error ? error.message : "Could not send the mobile verification code."); }
    finally { setContactVerificationBusy(false); }
  }

  async function verifyPhoneCode() {
    setContactVerificationBusy(true); setMessage("");
    try {
      const response = await fetch("/api/seller/phone-verification/verify", { method: "POST", headers: { "Content-Type": "application/json" }, credentials: "same-origin", cache: "no-store", body: JSON.stringify({ challengeId: phoneVerificationChallengeId, code: phoneVerificationCode }) });
      const data = await response.json().catch(() => ({}));
      if (!response.ok || data.verified !== true || typeof data.verificationToken !== "string") throw new Error(data.error || "Mobile verification failed.");
      setPhoneVerificationToken(data.verificationToken); setPhoneVerified(true); setMessage("Mobile number verified successfully.");
    } catch (error) { setMessage(error instanceof Error ? error.message : "Mobile verification failed."); }
    finally { setContactVerificationBusy(false); }
  }
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (mode === "signup") {
      if (!form.email.trim()) {
        setMessage("An email address is required to create your account.");
        return;
      }
      if (form.phone.trim() && !normalizeGhanaMobilePhone(form.phone)) {
        setMessage("Enter a valid Ghana mobile number, such as 0241234567 or +233241234567, or leave it blank and verify it later.");
        return;
      }
      if (!emailVerified || (!googleEmailVerified && (!emailVerificationChallengeId || !emailVerificationToken))) {
        setMessage("Verify your email address with the code before creating your account.");
        return;
      }
      if (form.password.length < 8 || form.password.length > 128) {
        setMessage("Use a password between 8 and 128 characters.");
        return;
      }
      if (!/[A-Z]/.test(form.password) || !/[a-z]/.test(form.password) || !/[0-9]/.test(form.password) || !/[^A-Za-z0-9]/.test(form.password)) {
        setMessage("Choose a password with an uppercase letter, a lowercase letter, a number and a special character.");
        return;
      }
      if (form.password !== form.confirmPassword) {
        setMessage("Passwords do not match. Re-enter the same password in both fields.");
        return;
      }
    }
    setBusy(true);
    setMessage("");

    try {
      const endpoint = mode === "signin" ? "/api/auth/signin" : "/api/auth/signup";
      let requestBody: BodyInit;
      const headers: HeadersInit = {};

      if (mode === "signin") {
        headers["Content-Type"] = "application/json";
        requestBody = JSON.stringify({ identifier: form.identifier, password: form.password });
      } else if (signupAccountType === "seller") {
        const payload = new FormData();
        Object.entries({
          firstName: form.firstName,
          surname: form.surname,
          email: form.email,
          phone: form.phone,
          emailVerificationChallengeId,
          emailVerificationToken,
          phoneVerificationChallengeId,
          phoneVerificationToken,
          password: form.password,
          accountType: "seller",
          businessType: sellerDetails.businessType,
          dateOfBirth: form.dateOfBirth,
          ghanaCardNumber: sellerDetails.ghanaCardNumber,
          sellerConsent: String(sellerDetails.sellerConsent),
          legalConsent: String(form.legalConsent),
          legalVersion: "2026-11-07",
          ghanaPostGpsAddress: sellerDetails.ghanaPostGpsAddress,
          shopLocation: sellerDetails.shopLocation,
          townCity: sellerDetails.townCity,
          storeName: sellerDetails.storeName,
          publishStoreName: String(sellerDetails.publishStoreName),
          description: sellerDetails.description,
          country: "Ghana",
          region: sellerDetails.region,
          businessCertificateNumber: sellerDetails.businessCertificateNumber,
        }).forEach(([key, value]) => payload.append(key, String(value)));

        const selectedFiles = new FormData(event.currentTarget);
        ["cardFront", "cardBack", "passportPhoto"].forEach((name) => {
          const file = selectedFiles.get(name);
          if (file instanceof File && file.size > 0) {
            const targetName = name === "cardFront" ? "ghanaCardFront" : name === "cardBack" ? "ghanaCardBack" : name;
            payload.append(targetName, file);
          }
        });
        selectedFiles.getAll("businessDocuments").forEach((file) => {
          if (file instanceof File && file.size > 0) payload.append("businessDocuments", file);
        });
        requestBody = payload;
      } else {
        headers["Content-Type"] = "application/json";
        requestBody = JSON.stringify({
          firstName: form.firstName,
          surname: form.surname,
          email: form.email,
          phone: form.phone,
          emailVerificationChallengeId,
          emailVerificationToken,
          phoneVerificationChallengeId,
          phoneVerificationToken,
          password: form.password,
          dateOfBirth: form.dateOfBirth,
          accountType: "buyer",
          legalConsent: form.legalConsent,
          legalVersion: "2026-10-27",
        });
      }

      const response = await fetch(endpoint, {
        method: "POST",
        headers,
        credentials: "same-origin",
        cache: "no-store",
        body: requestBody,
      });
      const data = await response.json().catch(() => ({}));
      if (mode === "signin" && data.mfaRequired === true) {
        const requestedReturnTo = new URLSearchParams(window.location.search).get("returnTo");
        const safeReturnTo = ["/cart", "/?saved=1", "/?notifications=1"].includes(requestedReturnTo || "") ? requestedReturnTo : null;
        window.location.assign(safeReturnTo ? "/account/mfa?returnTo=" + encodeURIComponent(safeReturnTo) : "/account/mfa");
        return;
      }
      if (data.requiresEmailVerification === true) {
        const requestedReturnTo = new URLSearchParams(window.location.search).get("returnTo");
        const safeReturnTo = ["/cart", "/?saved=1", "/?notifications=1"].includes(requestedReturnTo || "") ? requestedReturnTo : null;
        window.location.assign(`/verify-email?email=${encodeURIComponent(data.email || form.email || form.identifier)}${safeReturnTo ? `&returnTo=${encodeURIComponent(safeReturnTo)}` : ""}`);
        return;
      }

      if (!response.ok) {
        const serverMessage = typeof data.error === "string" ? data.error : "Unable to complete the request.";
        setMessage(serverMessage.includes("current Terms and Conditions")
          ? "The terms changed while this page was open. Reload this page, review the latest Terms and Conditions, and accept them before submitting again."
          : serverMessage);
        return;
      }

      if (data.requiresSignIn === true) {
        setUser(null);
        setAuthLoading(false);
        setForm((current) => ({ ...current, identifier: current.email || current.phone }));
        setMode("signin");
        setMessage(data.message || "Your account was created. Please sign in.");
        return;
      }

      setUser(data.user);
      setAuthLoading(false);
      await syncGuestCart();

      const continueToSeller = new URLSearchParams(window.location.search).get("continue") === "seller";
      if (continueToSeller && (mode === "signin" || mode === "signup")) {
        window.location.assign(data.user?.role === "seller" ? "/seller" : "/seller/onboarding");
        return;
      }
      const requestedReturnTo = new URLSearchParams(window.location.search).get("returnTo");
      const safeReturnTo = ["/cart", "/?saved=1", "/?notifications=1"].includes(requestedReturnTo || "") ? requestedReturnTo : null;
      if (safeReturnTo) {
        window.location.assign(safeReturnTo);
        return;
      }
      if (mode === "signup" && signupAccountType === "seller") {
        window.location.assign("/seller");
        return;
      }
      if (mode === "signup") {
        window.location.assign("/");
        return;
      }
      if (mode === "signin" && data.user?.advertiserAccount) {
        window.location.assign("/advertise");
        return;
      }
      setMessage((current) => current || data.message || "Welcome to Kejetia Market Online Shopping Mall.");
    } catch {
      setMessage("We could not reach the account service. Check your connection and try again.");
    } finally {
      setBusy(false);
    }
  }

  async function selectProfilePhoto(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    event.target.value = "";
    if (!file || !user) return;
    if (file.size <= 0 || file.size > 15 * 1024 * 1024) {
      setMessage("Choose a photo smaller than 15 MB. It will be resized and optimized before saving.");
      return;
    }
    setPhotoBusy(true); setMessage("");

    async function prepare(source: File) {
      const body = new FormData();
      body.append("file", source);
      const response = await fetch("/api/account/profile-photo", { method: "POST", body });
      const data = await response.json().catch(() => ({}));
      return { response, data };
    }

    try {
      let result = await prepare(file);
      if (!result.response.ok && result.response.status === 415) {
        const convertedFile = await prepareImageFileForUpload(file, "profile");
        result = await prepare(convertedFile);
      }
      if (!result.response.ok || typeof result.data.profilePhoto !== "string") {
        throw new Error(result.data.error || "Could not prepare this photo.");
      }
      setPendingPhoto(result.data.profilePhoto);
      setMessage("Photo prepared as a centered square 512 × 512 JPEG. Preview it, then save to apply it or cancel to keep your current photo.");
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "Could not prepare this photo.");
    } finally {
      setPhotoBusy(false);
    }
  }
  async function saveProfilePhoto() {
    if (!pendingPhoto || !user) return;
    setPhotoBusy(true); setMessage("");
    try {
      const response = await fetch("/api/account/profile-photo", { method: "PUT", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ profilePhoto: pendingPhoto }) });
      const data = await response.json().catch(() => ({})); if (!response.ok) throw new Error(data.error || "Could not save profile photo.");
      setUser(data.user); setPendingPhoto(null); setMessage("Profile photo saved to your account.");
    } catch (error) { setMessage(error instanceof Error ? error.message : "Could not save profile photo."); }
    finally { setPhotoBusy(false); }
  }
  function cancelProfilePhoto() {
    setPendingPhoto(null);
    setMessage("Photo change cancelled. Your saved profile photo is unchanged.");
  }
  function getProfileLink() {
    const id = user?._id || user?.id;
    return id ? `${window.location.origin}/profile/${encodeURIComponent(id)}` : "";
  }
  async function copyProfileLink() {
    const link = getProfileLink();
    if (!link) { setProfileLinkMessage("Your profile link is still loading. Refresh your account and try again."); return; }
    try {
      await navigator.clipboard.writeText(link);
      setProfileLinkMessage("Profile link copied. You can paste it anywhere.");
    } catch {
      setProfileLinkMessage(link);
    }
  }
  async function shareProfileLink() {
    const link = getProfileLink();
    if (!link) { setProfileLinkMessage("Your profile link is still loading. Refresh your account and try again."); return; }
    if (navigator.share) {
      try { await navigator.share({ title: "My Kejetia Market Online Shopping Mall profile", text: `Connect with me on Kejetia Market Online Shopping Mall.`, url: link }); setProfileLinkMessage("Share sheet opened."); }
      catch (error) { if (error instanceof Error && error.name !== "AbortError") setProfileLinkMessage("Sharing was unavailable. Copy your link instead."); }
    } else { await copyProfileLink(); }
  }
  async function signOut() {
    setBusy(true);
    setMessage("");
    try {
      const response = await fetch("/api/auth/signout", {
        method: "POST",
        cache: "no-store",
      });
      const data = await response.json().catch(() => ({}));
      if (!response.ok || data.ok !== true) {
        throw new Error(data.error || "We could not sign you out. Please try again.");
      }

      setUser(null);
      setPendingPhoto(null);
      setProfileLinkMessage("");
      setMessage("You have been signed out. Sign in or create an account to access your profile.");
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "We could not sign you out. Please try again.");
    } finally {
      setBusy(false);
    }
  }

  return <main className={`app-page ${!authLoading && !user ? "account-auth-wallpaper" : ""}`}>
    <div className="app-shell">
      <div className="account-layout">
        <section className="account-intro">
          <span className="section-kicker">YOUR MARKETPLACE ACCOUNT</span>
          <h1>Shop, sell and keep everything in one place.</h1>
          <p>Shop, track orders and manage your account in one place.</p>
          <div className="account-benefits">
            <span><ShoppingBag size={18} /> Cart and orders</span>
            <span><Store size={18} /> Seller tools</span>
            <span><UserRound size={18} /> Secure access</span>
          </div>
        </section>

        <section className="account-card">
          {authLoading ? <div className="account-loading" role="status" aria-live="polite"><h2>Checking your account…</h2><p className="muted">Please wait while we securely verify your sign-in status.</p></div> : user ? <>
            <div className="signed-in-badge">Signed in</div>
            <div className="profile-photo-editor"><div className="profile-photo-preview">{(pendingPhoto || user.profilePhotoUrl) ? <MarketplaceImage src={pendingPhoto || user.profilePhotoUrl || ""} alt={pendingPhoto ? "Selected profile photo preview" : "Profile photo"} fallbackSrc="/icons/icon-192.svg" /> : <UserRound size={34} />}</div><div className="profile-photo-copy"><h2>Hello, {user.firstName}</h2><p className="muted">{pendingPhoto ? "Previewing a new photo. Your current photo stays active until you save." : "Your saved photo stays on your account until you choose and save a replacement."}</p><input ref={photoInput} className="profile-photo-input" type="file" accept="image/*" onChange={selectProfilePhoto} /><button type="button" className="button button-soft" disabled={photoBusy} onClick={() => photoInput.current?.click()}><Camera size={16}/>{photoBusy ? "Preparing preview…" : pendingPhoto ? "Choose a different photo" : user.profilePhotoUrl ? "Change profile photo" : "Add profile photo"}</button>{pendingPhoto && <div className="profile-photo-actions"><button type="button" className="button button-primary" disabled={photoBusy} onClick={saveProfilePhoto}>{photoBusy ? "Saving…" : "Save photo"}</button><button type="button" className="button button-soft" disabled={photoBusy} onClick={cancelProfilePhoto}>Cancel</button></div>}</div></div>
            <p className="muted">Role: {user.role}{user.sellerStatus && user.sellerStatus !== "not_seller" ? ` · Seller: ${user.sellerStatus}` : ""}{user.businessType ? ` · Business: ${user.businessType}` : ""}</p>
            <div className="account-actions">
              <button type="button" className="button button-soft" onClick={copyProfileLink} disabled={!user._id && !user.id}><Copy size={16}/> Copy profile link</button>
              <button type="button" className="button button-soft" onClick={shareProfileLink} disabled={!user._id && !user.id}><Share2 size={16}/> Share profile</button>
            </div>
            {profileLinkMessage && <p className="form-message" role="status">{profileLinkMessage}</p>}
            <div className="account-actions">
              <Link className="button button-primary" href="/cart">Open my cart</Link>
              <Link className="button button-soft" href="/orders">My orders</Link>
              {user.role === "buyer" && <Link className="button button-soft" href="/seller/register"><Store size={16} /> Apply to become a seller</Link>}
              <Link className="button button-soft" href="/settings">Settings</Link>
              {(user.role === "buyer" || user.role === "seller") && <Link className="button button-soft" href="/advertise"><Megaphone size={16} /> Business &amp; advertising portal</Link>}
              {canManageStaff(user.role) && <><Link className="button button-soft" href="/admin/staff"><ShieldCheck size={16} /> Staff access</Link><Link className="button button-soft" href="/admin/advertising"><Megaphone size={16} /> Advertising review</Link></>}
              {canReviewAdvertising(user.role, user.staffPermissions) && user.role !== "super_admin" && <Link className="button button-soft" href="/admin/advertising"><ShieldCheck size={16} /> Advertising review</Link>}
              {user.role === "seller" && <Link className="button button-soft" href="/seller"><Store size={16} /> Seller Centre</Link>}
              <button className="button button-dark" onClick={signOut}><LogOut size={16} /> Sign out</button>
            </div>
          </> : <>
            <h2>{mode === "signin" ? "Welcome back" : "Create your account"}</h2>
            <p className="muted">{mode === "signin" ? "Enter your email or phone number and password." : "Create an account to shop and manage orders."}</p>

            <form className="form-stack" onSubmit={submit}>

              {mode === "signup" && <div className="form-grid">
                <label>First name<input value={form.firstName} onChange={e => setForm({...form, firstName:e.target.value})} autoComplete="given-name" required /></label>
                <label>Surname<input value={form.surname} onChange={e => setForm({...form, surname:e.target.value})} autoComplete="family-name" required /></label>
              </div>}
              {mode === "signin" ? (
                <label>Email or phone
                  <input value={form.identifier} onChange={e => setForm({...form, identifier:e.target.value})} autoComplete="username" required />
                </label>
              ) : (
                <div className="form-grid">
                  <label>Email address
                    <input
                      value={form.email}
                      onChange={e => {
                        setForm({...form, email:e.target.value});
                         setGoogleEmailVerified(false);
                        setEmailVerified(false);
                        setEmailVerificationChallengeId("");
                        setEmailVerificationToken("");
                        setPhoneVerified(false);
                        setPhoneVerificationChallengeId("");
                        setPhoneVerificationToken("");
                      }}
                      type="email" autoComplete="email" inputMode="email" maxLength={254}
                      aria-describedby="signup-contact-guidance" required
                      readOnly={emailVerified}
                    />
                  </label>
                  <label>Phone number
                    <input
                      value={form.phone}
                      onChange={e => {
                        setForm({...form, phone:formatGhanaMobileInput(e.target.value)});
                        setPhoneVerified(false);
                        setPhoneVerificationChallengeId("");
                        setPhoneVerificationToken("");
                      }}
                      type="tel" autoComplete="tel" inputMode="tel" pattern="(0[25][0-9]{8}|[+]233[25][0-9]{8}|233[25][0-9]{8})" maxLength={13}
                      placeholder="0241234567 or +233241234567 (optional)" aria-describedby="signup-contact-guidance"
                      readOnly={phoneVerified}
                    />
                  </label>
                  <small id="signup-contact-guidance" className="muted form-grid-full">
                    Email verification is required. Phone verification is optional; leave the number blank or verify it now, and you can verify it later in account settings.
                  </small>
                  <div className="contact-verification-panel form-grid-full">
                      <div className="contact-verification-item">
                        <strong>{emailVerified ? "Email verified" : "Verify email address"}</strong>
                        {!emailVerified && (
                          <>
                            <button type="button" className={`button ${isValidSignupEmail ? "button-primary" : "button-soft"}`} disabled={contactVerificationBusy || !isValidSignupEmail} onClick={requestEmailCode}>
                              {contactVerificationBusy ? "Please wait…" : emailVerificationChallengeId ? "Resend email code" : "Send email code"}
                            </button>
                            {emailVerificationChallengeId && (
                              <div className="verification-code-row">
                                <input aria-label="Email verification code" inputMode="numeric" autoComplete="one-time-code" pattern="[0-9]{6}" minLength={6} maxLength={6} value={emailVerificationCode} onChange={e => setEmailVerificationCode(e.target.value.replace(/\D/g, "").slice(0, 6))} placeholder="6-digit code" />
                                <button type="button" className="button button-primary" disabled={contactVerificationBusy || emailVerificationCode.length !== 6} onClick={verifyEmailCode}>Verify email</button>
                              </div>
                            )}
                          </>
                        )}
                      </div>
                      <div className="contact-verification-item">
                        <strong>{phoneVerified ? "Mobile number verified" : "Verify Ghana mobile number (optional)"}</strong>
                        {!phoneVerified && (
                          <>
                            <button type="button" className={`button ${hasSignupPhone && isValidSignupPhone ? "button-primary" : "button-soft"}`} disabled={contactVerificationBusy || !emailVerified || !hasSignupPhone || !isValidSignupPhone} onClick={requestPhoneCode}>
                              {contactVerificationBusy ? "Please wait…" : phoneVerificationChallengeId ? "Resend mobile code" : "Send mobile code"}
                            </button>
                            {phoneVerificationChallengeId && (
                              <div className="verification-code-row">
                                <input aria-label="Mobile verification code" inputMode="numeric" autoComplete="one-time-code" pattern="[0-9]{6}" minLength={6} maxLength={6} value={phoneVerificationCode} onChange={e => setPhoneVerificationCode(e.target.value.replace(/\D/g, "").slice(0, 6))} placeholder="6-digit code" />
                                <button type="button" className="button button-primary" disabled={contactVerificationBusy || phoneVerificationCode.length !== 6} onClick={verifyPhoneCode}>Verify mobile</button>
                              </div>
                            )}
                          </>
                        )}
                      </div>
                  </div>
                </div>
              )}
              <label>Password
                <input style={{ width: "100%" }} value={form.password} onChange={e => setForm({...form, password:e.target.value})} type={showPassword ? "text" : "password"} minLength={8} maxLength={128} autoComplete={mode === "signin" ? "current-password" : "new-password"} aria-describedby={mode === "signup" ? "password-guidance" : undefined} required />
                <button type="button" className="button button-soft" style={{ alignSelf: "flex-start", display: "inline-flex", alignItems: "center", gap: 6 }} aria-label={showPassword ? "Hide password" : "Show password"} aria-pressed={showPassword} onClick={() => setShowPassword(value => !value)}>{showPassword ? <EyeOff size={16} /> : <Eye size={16} />} {showPassword ? "Hide password" : "Show password"}</button>
                {mode === "signup" && <div id="password-guidance" className="password-requirements" aria-label="Password requirements" style={{ display: "flex", flexDirection: "column", alignItems: "stretch", gap: 9, marginTop: 8 }}><strong style={{ fontSize: 14 }}>Password requirements</strong><p className="muted" style={{ margin: 0 }}>Your password must meet all of the following:</p><ul style={{ display: "flex", flexDirection: "column", alignItems: "stretch", gap: 9, listStyle: "none", padding: 0, margin: 0 }}>{passwordRequirements.map(requirement => <li key={requirement.label} style={{ display: "flex", alignItems: "flex-start", gap: 9, lineHeight: 1.45, color: requirement.met ? "#16803d" : "var(--text-color, #4b5563)" }}>{requirement.met ? <CheckCircle2 size={18} aria-hidden="true" style={{ flexShrink: 0, marginTop: 2 }} /> : <Circle size={18} aria-hidden="true" style={{ flexShrink: 0, marginTop: 2, color: "#8b9298" }} />}<span>{requirement.label}</span></li>)}</ul></div>}
              </label>
              {mode === "signin" ? <p className="muted" style={{ margin: 0 }}><Link href="/forgot-password">Forgot password?</Link></p> : <label>Confirm password
                <input style={{ width: "100%" }} value={form.confirmPassword} onChange={e => setForm({...form, confirmPassword:e.target.value})} type={showConfirmPassword ? "text" : "password"} minLength={8} maxLength={128} autoComplete="new-password" aria-describedby="confirm-password-guidance" required />
                <button type="button" className="button button-soft" style={{ alignSelf: "flex-start", display: "inline-flex", alignItems: "center", gap: 6 }} aria-label={showConfirmPassword ? "Hide confirmation password" : "Show confirmation password"} aria-pressed={showConfirmPassword} onClick={() => setShowConfirmPassword(value => !value)}>{showConfirmPassword ? <EyeOff size={16} /> : <Eye size={16} />} {showConfirmPassword ? "Hide password" : "Show password"}</button>
                <small id="confirm-password-guidance" className="muted">Enter the same password again to confirm it.</small>
              </label>}

              {mode === "signup" && <label>Date of birth<input type="date" value={form.dateOfBirth} onChange={e => setForm({...form, dateOfBirth:e.target.value})} min="1900-01-01" max={new Date(Date.UTC(new Date().getUTCFullYear() - 18, new Date().getUTCMonth(), new Date().getUTCDate())).toISOString().slice(0, 10)} required /><small className="muted">You must be at least 18. Your date of birth is kept private.</small></label>}
              {mode === "signup" && signupAccountType === "seller" && <section className="form-stack seller-signup-details">
                <h3>Vendor application — complete all required fields</h3><p className="muted">Your vendor account will be reviewed for approval once you submit your application and meet all requirements.</p>
                <label>Ghana Card number<input value={sellerDetails.ghanaCardNumber} onChange={e => setSellerDetails({...sellerDetails, ghanaCardNumber:e.target.value.toUpperCase()})} placeholder="GHA-XXXXXXXXX-X" pattern="GHA-[0-9]{9}-[0-9]" title="Use the format GHA-XXXXXXXXX-X" autoComplete="off" required /></label>
                <div className="form-grid">
                  <label>GhanaPostGPS digital address<input value={sellerDetails.ghanaPostGpsAddress} onChange={e => setSellerDetails({...sellerDetails, ghanaPostGpsAddress:e.target.value.toUpperCase()})} required /></label><label>Town / city<input value={sellerDetails.townCity} onChange={e => setSellerDetails({...sellerDetails, townCity:e.target.value})} required /></label>
                  <label>Region<select value={sellerDetails.region} onChange={e => setSellerDetails({...sellerDetails, region:e.target.value})} required><option value="">Select region</option>{["Ahafo","Ashanti","Bono","Bono East","Central","Eastern","Greater Accra","North East","Northern","Oti","Savannah","Upper East","Upper West","Volta","Western","Western North"].map(region => <option key={region} value={region}>{region}</option>)}</select></label><label>Shop location / street address<input value={sellerDetails.shopLocation} onChange={e => setSellerDetails({...sellerDetails, shopLocation:e.target.value})} required /></label>
                  <label>Shop / store name<input value={sellerDetails.storeName} onChange={e => setSellerDetails({...sellerDetails, storeName:e.target.value})} maxLength={100} required /></label><label>Business type<select value={sellerDetails.businessType} onChange={e => setSellerDetails({...sellerDetails, businessType:e.target.value})} required><option value="retail">Retail</option><option value="wholesale">Wholesale</option><option value="suppliers">Suppliers</option><option value="manufacturers">Manufacturers</option></select></label>
                </div>
                <label className="legal-consent"><input type="checkbox" checked={sellerDetails.publishStoreName} onChange={e => setSellerDetails({...sellerDetails, publishStoreName:e.target.checked})} /><span>Publish my shop / store name on my product listings (optional)</span></label>
                <small className="muted">When enabled, buyers can see the shop name you provided. When disabled, your shop name and personal name will not be shown on public product listings.</small>
                <label>Store description<textarea value={sellerDetails.description} onChange={e => setSellerDetails({...sellerDetails, description:e.target.value})} maxLength={1000} rows={3} required /></label>
                <label>Business registration certificate number (optional)<input value={sellerDetails.businessCertificateNumber} onChange={e => setSellerDetails({...sellerDetails, businessCertificateNumber:e.target.value})} maxLength={100} /></label>
                <label>Business certificate document (optional)<input type="file" name="businessDocuments" accept="image/jpeg,image/png,image/webp,application/pdf,.pdf" onChange={e => { const file = e.target.files?.[0]; if (file && (file.size <= 0 || file.size > 15 * 1024 * 1024)) { e.target.value = ""; setMessage("Business certificate must be 15 MB or smaller."); } else { setMessage(""); } }} /></label>
                <small className="muted">Submit a photo or PDF of your business certificate for review. Approved certificates earn a verification badge to help build trust with buyers. Optional; maximum 15 MB.</small>
                <h3>Identity documents</h3><p className="muted">Required for vendor verification. Stored privately, not as public product images. Maximum 15 MB per file.</p>
                <label>Ghana Card — front<input type="file" accept="image/jpeg,image/png,image/webp" required onChange={e => selectSellerDocument("cardFront", e)} /></label>
                <label>Ghana Card — back<input type="file" accept="image/jpeg,image/png,image/webp" required onChange={e => selectSellerDocument("cardBack", e)} /></label>
                <label>Passport-size photo<input type="file" accept="image/jpeg,image/png,image/webp" required onChange={e => selectSellerDocument("passportPhoto", e)} /></label>
                <label className="legal-consent"><input type="checkbox" checked={sellerDetails.sellerConsent} onChange={e => setSellerDetails({...sellerDetails, sellerConsent:e.target.checked})} required /><span>I consent to Kejetia Market using my identity and contact information for vendor verification. I understand my vendor application will be reviewed before selling is enabled.</span></label>
              </section>}
              
                            {mode === "signup" && <section className="legal-consent-panel" aria-labelledby="legal-consent-heading">
                <h3 id="legal-consent-heading">Terms and privacy</h3>
                <p>Review the policies that apply to your account.</p>
                <ul className="legal-document-links">
                  <li><Link href="/legal#terms">Terms and Conditions</Link></li>
                  <li><Link href="/legal#buyer-agreement">Buyer Agreement</Link></li>
                  <li><Link href="/legal#privacy">Privacy Policy</Link></li>
                  <li><Link href="/legal#refunds">Refunds and Returns</Link></li>
                </ul>
                <label className="legal-consent">
                  <input type="checkbox" checked={form.legalConsent} onChange={e => setForm({...form, legalConsent:e.target.checked})} required />
                  <span>I agree to the Terms and Conditions and applicable policies.</span>
                </label>
              </section>}
              <button className="button button-primary full" disabled={busy || (mode === "signup" && !form.legalConsent)}>{busy ? "Please wait…" : mode === "signin" ? <><LogIn size={16} /> Sign in</> : "Create account"}</button>
              <div role="separator" aria-label="or continue with Google" style={{ display: "flex", alignItems: "center", gap: 12, color: "var(--muted-color, #6b7280)", fontSize: 13, margin: "4px 0" }}>
                <span aria-hidden="true" style={{ height: 1, flex: 1, background: "var(--border-color, #e5e7eb)" }} />
                or
                <span aria-hidden="true" style={{ height: 1, flex: 1, background: "var(--border-color, #e5e7eb)" }} />
              </div>
              <button
                type="button"
                onClick={beginGoogleAuth}
                disabled={busy || googleBusy || (mode === "signup" && !form.legalConsent)}
                aria-label={mode === "signin" ? "Sign in with Google" : "Sign up with Google"}
                className="full"
                style={{
                  minHeight: 48,
                  width: "100%",
                  display: "inline-flex",
                  alignItems: "center",
                  justifyContent: "center",
                  gap: 12,
                  padding: "0 16px",
                  border: "1px solid #dadce0",
                  borderRadius: 6,
                  background: "#ffffff",
                  color: "#3c4043",
                  fontSize: 14,
                  fontWeight: 600,
                  letterSpacing: "0.1px",
                  lineHeight: 1.4,
                  boxShadow: "0 1px 2px rgba(60,64,67,0.08)",
                  cursor: busy || googleBusy || (mode === "signup" && !form.legalConsent) ? "not-allowed" : "pointer",
                  opacity: busy || googleBusy || (mode === "signup" && !form.legalConsent) ? 0.65 : 1,
                  transition: "background-color 140ms ease, box-shadow 140ms ease, border-color 140ms ease"
                }}
              >
                {googleBusy ? (
                  <span role="status">Connecting to Google…</span>
                ) : (
                  <>
                    <svg width="20" height="20" viewBox="0 0 48 48" aria-hidden="true" focusable="false">
                      <path fill="#EA4335" d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5z" />
                      <path fill="#4285F4" d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.26 5.48-4.76 7.18l7.73 6C44.42 37.96 46.98 31.8 46.98 24.55z" />
                      <path fill="#FBBC05" d="M10.53 28.59A14.4 14.4 0 0 1 9.75 24c0-1.59.27-3.12.76-4.59l-7.98-6.19A23.9 23.9 0 0 0 0 24c0 3.87.93 7.52 2.56 10.78l7.97-6.19z" />
                      <path fill="#34A853" d="M24 48c6.48 0 11.93-2.13 15.91-5.8l-7.73-6c-2.14 1.45-4.89 2.3-8.18 2.3-6.26 0-11.57-4.22-13.47-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48z" />
                    </svg>
                    <span>{mode === "signin" ? "Sign in with Google" : "Sign up with Google"}</span>
                  </>
                )}
              </button>
              {message && <div className="form-message" role="status">{message}</div>}
              <p className="muted" style={{ margin: 0, textAlign: "center" }}>
                {mode === "signin" ? <>Don&apos;t have an account? <Link href="/signup" style={{ color: "var(--brand-orange-contrast)", fontWeight: 600 }}>Sign up</Link></> : <>Already have an account? <Link href="/account" style={{ color: "var(--brand-orange-contrast)", fontWeight: 600 }} onClick={() => { setMode("signin"); setMessage(""); }}>Sign in</Link></>}
              </p>
              {mode === "signup" && <section className="seller-invitation" aria-labelledby="seller-invitation-heading" style={{ marginTop: 20, padding: 20, border: "2px solid var(--brand-orange-contrast)", borderRadius: 16, textAlign: "center" }}>
                <h3 id="seller-invitation-heading">Want to sell on Kejetia Market Online Shopping Mall?</h3>
                <p className="muted">Join our marketplace and start selling your products to customers.</p>
                <Link className="button button-primary" href="/seller/onboarding" style={{ background: "var(--brand-orange-contrast)", border: "2px solid var(--brand-orange-contrast)", color: "#ffffff", justifyContent: "center" }}><Store size={16} /> Sign up as a vendor</Link>
              </section>}
            </form>
          </>}
        </section>
      </div>
    </div>
  </main>;
}
