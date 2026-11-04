"use client";

import { ChangeEvent, FormEvent, useEffect, useRef, useState } from "react";
import MarketplaceImage from "@/components/MarketplaceImage";
import { prepareImageFileForUpload } from "@/lib/image-client";
import Link from "next/link";
import { canReviewAdvertising, canManageStaff } from "@/lib/role-permissions.mjs";
import { ArrowLeft, Camera, Copy, Share2, LogIn, LogOut, ShoppingBag, ShieldCheck, Store, UserRound, Megaphone } from "lucide-react";

type User = { _id?: string; id?: string; firstName: string; surname: string; email?: string | null; phone?: string | null; role: string; staffPermissions?: string[]; sellerStatus?: string; advertiserAccount?: boolean; businessType?: string | null; profilePhotoUrl?: string | null };

export default function AccountPage() {
  const [mode, setMode] = useState<"signin" | "signup">("signin");
  const [accountType, setAccountType] = useState<"buyer" | "seller">("buyer");
  const [form, setForm] = useState({ firstName: "", surname: "", identifier: "", email: "", phone: "", password: "", dateOfBirth: "", ghanaCardNumber: "", businessType: "retail" as BusinessType, sellerConsent: false, legalConsent: false, ghanaPostGpsAddress: "", shopLocation: "", townCity: "", storeName: "", description: "", country: "Ghana", region: "", businessCertificateNumber: "" });
  const [signupAccountType, setSignupAccountType] = useState<"buyer" | "seller">("buyer");
  const [sellerDetails, setSellerDetails] = useState({ ghanaCardNumber: "", ghanaPostGpsAddress: "", townCity: "", shopLocation: "", storeName: "", description: "", region: "", businessType: "retail", businessCertificateNumber: "", sellerConsent: false });
  const [sellerDocuments, setSellerDocuments] = useState<{ cardFront: File | null; cardBack: File | null; passportPhoto: File | null }>({ cardFront: null, cardBack: null, passportPhoto: null });
  const [form, setForm] = useState({ firstName: "", surname: "", identifier: "", email: "", phone: "", password: "", dateOfBirth: "", ghanaCardNumber: "", legalConsent: false });
  const [user, setUser] = useState<User | null>(null);
  const [authLoading, setAuthLoading] = useState(true);
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);
  const [photoBusy, setPhotoBusy] = useState(false);
  const [profileLinkMessage, setProfileLinkMessage] = useState("");
  const [pendingPhoto, setPendingPhoto] = useState<string | null>(null);
  const photoInput = useRef<HTMLInputElement>(null);

  useEffect(() => {
    const requestedMode = new URLSearchParams(window.location.search).get("mode");
    if (requestedMode === "signup") setMode("signup");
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
        setUser(response.ok && data.authenticated === true && data.user ? data.user : null);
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
      for (const [productId, quantity] of Object.entries(parsed as Record<string, unknown>)) {
        if (!/^[a-f\d]{24}$/i.test(productId) || !Number.isInteger(quantity) || Number(quantity) < 1) continue;
        const response = await fetch("/api/cart", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ productId, quantity }),
        });
        if (!response.ok) {
          const data = await response.json().catch(() => ({}));
          setMessage(data.error || "Some saved items could not be synced. Your local cart is preserved.");
        }
      }
    } catch {
      setMessage("Could not sync saved cart items. Your local cart is preserved.");
    }
  }
  function selectSellerDocument(field: keyof typeof sellerDocuments, event: ChangeEvent<HTMLInputElement>) {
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

  async function submit(event: FormEvent) {
    event.preventDefault();
    setBusy(true); setMessage("");
    const endpoint = mode === "signin" ? "/api/auth/signin" : "/api/auth/signup";
    let requestOptions: RequestInit;
    if (mode === "signin") {
      requestOptions = { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ identifier: form.identifier, password: form.password }) };
    } else if (accountType === "seller") {
      const payload = new FormData();
      Object.entries({
        firstName: form.firstName, surname: form.surname, email: form.email, phone: form.phone,
        password: form.password, accountType, businessType: form.businessType, dateOfBirth: form.dateOfBirth,
        ghanaCardNumber: form.ghanaCardNumber, sellerConsent: String(form.sellerConsent),
        legalConsent: String(form.legalConsent), legalVersion: "2026-10-27",
        ghanaPostGpsAddress: form.ghanaPostGpsAddress, shopLocation: form.shopLocation,
        townCity: form.townCity, storeName: form.storeName, description: form.description,
        country: form.country, region: form.region, businessCertificateNumber: form.businessCertificateNumber
      }).forEach(([key, value]) => payload.append(key, value));
      const selectedFiles = new FormData(event.currentTarget as HTMLFormElement);
      ["ghanaCardFront", "ghanaCardBack", "passportPhoto"].forEach((name) => {
        const file = selectedFiles.get(name);
        if (file instanceof File) payload.append(name, file);
      });
      selectedFiles.getAll("businessDocuments").forEach((file) => {
        if (file instanceof File && file.size > 0) payload.append("businessDocuments", file);
      });
      requestOptions = { method: "POST", body: payload };
    } else {
      requestOptions = { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({
        firstName: form.firstName, surname: form.surname, email: form.email, phone: form.phone,
        password: form.password, accountType, legalConsent: form.legalConsent, legalVersion: "2026-10-27"
      }) };
    }

    const response = await fetch(endpoint, requestOptions);
    const data = await response.json().catch(() => ({}));
    setBusy(false);
    if (!response.ok) { setMessage(data.error || "Unable to complete the request."); return; }
    setUser(data.user);
    await syncGuestCart();
    if (mode === "signin" && data.user?.advertiserAccount) { window.location.assign("/advertise"); return; }
    if (mode === "signup" && data.user?.role === "seller") { window.location.assign("/seller"); return; }
    setMessage((current) => current || data.message || "Welcome to Kejetia Market Online Shopping Mall.");
    setBusy(true);
    setMessage("");
    try {
      const endpoint = mode === "signin" ? "/api/auth/signin" : "/api/auth/signup";
      const isSellerSignup = mode === "signup" && signupAccountType === "seller";
      let requestBody: BodyInit;
      const headers: HeadersInit = {};
      if (mode === "signin") {
        headers["Content-Type"] = "application/json";
        requestBody = JSON.stringify({ identifier: form.identifier, password: form.password });
      } else if (isSellerSignup) {
        const data = new FormData();
        Object.entries({ firstName: form.firstName, surname: form.surname, email: form.email, phone: form.phone, password: form.password, dateOfBirth: form.dateOfBirth, accountType: "seller", legalConsent: String(form.legalConsent), legalVersion: "2026-10-27", ...sellerDetails, sellerConsent: String(sellerDetails.sellerConsent) }).forEach(([key, value]) => data.append(key, String(value)));
        if (sellerDocuments.cardFront) data.append("cardFront", sellerDocuments.cardFront);
        if (sellerDocuments.cardBack) data.append("cardBack", sellerDocuments.cardBack);
        if (sellerDocuments.passportPhoto) data.append("passportPhoto", sellerDocuments.passportPhoto);
        requestBody = data;
      } else {
        headers["Content-Type"] = "application/json";
        requestBody = JSON.stringify({ firstName: form.firstName, surname: form.surname, email: form.email, phone: form.phone, password: form.password, dateOfBirth: form.dateOfBirth, accountType: "buyer", legalConsent: form.legalConsent, legalVersion: "2026-10-27" });
      }
      const response = await fetch(endpoint, { method: "POST", headers, credentials: "same-origin", cache: "no-store", body: requestBody });
      const data = await response.json().catch(() => ({}));
      if (!response.ok) {
        setMessage(data.error || "Unable to complete the request.");
        return;
      }

      if (data.requiresSignIn === true) {
        setUser(null);
        setAuthLoading(false);
        setForm(current => ({ ...current, identifier: current.email || current.phone }));
        setMode("signin");
        setMessage(data.message || "Your account was created. Please sign in.");
        return;
      }
      setUser(data.user);
      setAuthLoading(false);
      await syncGuestCart();
      if (mode === "signup" && signupAccountType === "seller") {
        window.location.assign("/seller");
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

  return <main className="app-page">
    <div className="app-shell">
      <Link className="back-link" href="/"><ArrowLeft size={16} /> Kejetia Market Online Shopping Mall</Link>
      <div className="account-layout">
        <section className="account-intro">
          <span className="section-kicker">YOUR MARKETPLACE ACCOUNT</span>
          <h1>Shop, sell and keep everything in one place.</h1>
          <p>One secure account for shopping, orders, saved items and seller tools across the Kejetia Market Online Shopping Mall web and mobile experience.</p>
          <div className="account-benefits">
            <span><ShoppingBag size={18} /> Persistent cart and orders</span>
            <span><Store size={18} /> Seller onboarding and inventory</span>
            <span><UserRound size={18} /> Protected account sessions</span>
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
              {user.role === "buyer" && <Link className="button button-soft" href="/seller">Apply to become a seller</Link>}
              <Link className="button button-soft" href="/settings">Settings</Link>
              {(user.role === "buyer" || user.role === "seller") && <Link className="button button-soft" href="/advertise"><Megaphone size={16} /> Business &amp; advertising portal</Link>}
              {canManageStaff(user.role) && <><Link className="button button-soft" href="/admin/staff"><ShieldCheck size={16} /> Staff access</Link><Link className="button button-soft" href="/admin/advertising"><Megaphone size={16} /> Advertising review</Link></>}
              {canReviewAdvertising(user.role, user.staffPermissions) && user.role !== "super_admin" && <Link className="button button-soft" href="/admin/advertising"><ShieldCheck size={16} /> Advertising review</Link>}
              {user.role === "seller" && <Link className="button button-soft" href="/seller"><Store size={16} /> Seller Centre</Link>}
              <button className="button button-dark" onClick={signOut}><LogOut size={16} /> Sign out</button>
            </div>
          </> : <>
            <div className="auth-switch">
              <button className={mode === "signin" ? "active" : ""} onClick={() => setMode("signin")}>Sign in</button>
              <button className={mode === "signup" ? "active" : ""} onClick={() => setMode("signup")}>Create account</button>
            </div>
            <h2>{mode === "signin" ? "Welcome back" : "Create your account"}</h2>
            <p className="muted">{mode === "signin" ? "Use your email or phone and password." : "Choose whether you’re joining as a buyer or seller. Seller registration includes your application; selling begins after Super Admin approval."}</p>

            <form className="form-stack" onSubmit={submit}>
              {mode === "signup" && <fieldset className="form-stack" style={{ border: 0, padding: 0, margin: 0 }}>
                <legend className="field-label">I want to join as</legend>
                <div className="form-grid">
                  <button type="button" className={`button ${signupAccountType === "buyer" ? "button-primary" : "button-soft"}`} aria-pressed={signupAccountType === "buyer"} onClick={() => setSignupAccountType("buyer")}><ShoppingBag size={16} /> Buyer</button>
                  <button type="button" className={`button ${signupAccountType === "seller" ? "button-primary" : "button-soft"}`} aria-pressed={signupAccountType === "seller"} onClick={() => setSignupAccountType("seller")}><Store size={16} /> Seller</button>
                </div>
                <small className="muted">{signupAccountType === "seller" ? "Complete your seller profile and identity documents here. Your account and application are submitted together; selling starts only after Super Admin approval." : "Shop, place orders, save products and manage your cart."}</small>
              </fieldset>}
              {mode === "signup" && <div className="form-grid">
                <label>First name<input value={form.firstName} onChange={e => setForm({...form, firstName:e.target.value})} autoComplete="given-name" required /></label>
                <label>Surname<input value={form.surname} onChange={e => setForm({...form, surname:e.target.value})} autoComplete="family-name" required /></label>
              </div>}
              {mode === "signin" ? <label>Email or phone<input value={form.identifier} onChange={e => setForm({...form, identifier:e.target.value})} autoComplete="username" required /></label> : <div className="form-grid">
                <label>Email<input value={form.email} onChange={e => setForm({...form, email:e.target.value})} type="email" autoComplete="email" /></label>
                <label>Phone<input value={form.phone} onChange={e => setForm({...form, phone:e.target.value})} autoComplete="tel" required={accountType === "seller"} /></label>
              </div>}
              <label>Password<input value={form.password} onChange={e => setForm({...form, password:e.target.value})} type="password" minLength={8} autoComplete={mode === "signin" ? "current-password" : "new-password"} required /></label>
              {mode === "signup" && <div className="account-type">
                <span>Account type</span>
                <button type="button" className={accountType === "buyer" ? "selected" : ""} onClick={() => setAccountType("buyer")}><ShoppingBag size={15} /> Buyer</button>
                <button type="button" className={accountType === "seller" ? "selected" : ""} onClick={() => setAccountType("seller")}><Store size={15} /> Seller</button>
              </div>}
              {mode === "signup" && accountType === "seller" && <section className="seller-signup-verification">
                <h3>Seller registration and verification</h3>
                <p>Complete your identity and shop information now. Your seller application will be submitted with your account, so you will not need to register again in Seller Centre.</p>
                <div className="form-grid">
                  <label>Date of birth<input type="date" value={form.dateOfBirth} onChange={e => setForm({...form, dateOfBirth:e.target.value})} max={new Date().toISOString().slice(0,10)} required /></label>
                  <label>Ghana Card number<input value={form.ghanaCardNumber} onChange={e => setForm({...form, ghanaCardNumber:e.target.value.toUpperCase()})} placeholder="GHA-XXXXXXXXX-X" pattern="GHA-[0-9]{9}-[0-9]" title="Use the format GHA-XXXXXXXXX-X" autoComplete="off" required /></label>
                  <label>GhanaPostGPS digital address<input value={form.ghanaPostGpsAddress} onChange={e => setForm({...form, ghanaPostGpsAddress:e.target.value.toUpperCase()})} placeholder="e.g. GA-123-4567" required /></label>
                  <label>Town / city<input value={form.townCity} onChange={e => setForm({...form, townCity:e.target.value})} placeholder="e.g. Techiman" required /></label>
                  <label>Shop location / street address<input value={form.shopLocation} onChange={e => setForm({...form, shopLocation:e.target.value})} placeholder="Street, market, shop number or landmark" required /></label>
                  <label>Region<select value={form.region} onChange={e => setForm({...form, region:e.target.value})} required><option value="">Select a region</option>{["Ahafo","Ashanti","Bono","Bono East","Central","Eastern","Greater Accra","North East","Northern","Oti","Savannah","Upper East","Upper West","Volta","Western","Western North"].map(region => <option key={region} value={region}>{region}</option>)}</select></label>
                  <label>Business type<select value={form.businessType} onChange={e => setForm({...form, businessType:e.target.value as BusinessType})} required><option value="retail">Retail</option><option value="wholesale">Wholesale</option><option value="suppliers">Suppliers</option><option value="manufacturers">Manufacturers</option></select></label>
                  <label>Store name<input value={form.storeName} onChange={e => setForm({...form, storeName:e.target.value})} placeholder="Your shop or business name" required /></label>
                </div>
                <label>Store description<textarea value={form.description} onChange={e => setForm({...form, description:e.target.value})} rows={3} maxLength={1000} placeholder="Tell customers what your shop sells (optional)" /></label>
                <input type="hidden" value={form.country} readOnly />
                <label>Business registration certificate number (optional)<input value={form.businessCertificateNumber} onChange={e => setForm({...form, businessCertificateNumber:e.target.value})} /></label>
                <div className="detail-form-note"><b>Required identity documents</b><small>Upload clear images of the front and back of your Ghana Card and a passport-size photo. These files are stored privately for seller verification and are never shown as public product images. Maximum 15 MB per file.</small></div>
                <label>Ghana Card front image<input type="file" name="ghanaCardFront" accept="image/jpeg,image/png,image/webp" required /></label>
                <label>Ghana Card back image<input type="file" name="ghanaCardBack" accept="image/jpeg,image/png,image/webp" required /></label>
                <label>Passport-size photo<input type="file" name="passportPhoto" accept="image/jpeg,image/png,image/webp" required /></label>
                <div className="detail-form-note"><b>Optional business documents</b><small>You may add a business certificate, tax document or business licence. These are optional and do not block submission.</small></div>
                <label>Supporting business documents<input type="file" name="businessDocuments" accept="image/jpeg,image/png,image/webp,application/pdf" multiple /></label>
                <label className="seller-consent"><input type="checkbox" checked={form.sellerConsent} onChange={e => setForm({...form, sellerConsent:e.target.checked})} required /><span>I confirm these details are accurate and consent to their secure use for seller identity verification and fraud prevention.</span></label>
                <label>Email<input value={form.email} onChange={e => setForm({...form, email:e.target.value})} type="email" autoComplete="email" required={!form.phone} /></label>
                <label>Phone<input value={form.phone} onChange={e => setForm({...form, phone:e.target.value})} autoComplete="tel" required={signupAccountType === "seller" || !form.email} /></label>
              </div>}
              {mode === "signup" && <label>Date of birth<input type="date" value={form.dateOfBirth} onChange={e => setForm({...form, dateOfBirth:e.target.value})} max={new Date(Date.UTC(new Date().getUTCFullYear() - 18, new Date().getUTCMonth(), new Date().getUTCDate())).toISOString().slice(0, 10)} required /><small className="muted">You must be at least 18 to register online. Under-18 registration requires a parent or legal guardian consent process that is not currently available online. Your date of birth is private and will not appear on your public profile.</small></label>}
              {mode === "signup" && signupAccountType === "seller" && <section className="form-stack seller-signup-details">
                <h3>Seller application — complete all required fields</h3><p className="muted">Your seller account and application are created together. Selling tools remain locked until Super Admin approves your application.</p>
                <label>Ghana Card number<input value={sellerDetails.ghanaCardNumber} onChange={e => setSellerDetails({...sellerDetails, ghanaCardNumber:e.target.value.toUpperCase()})} placeholder="GHA-XXXXXXXXX-X" pattern="GHA-[0-9]{9}-[0-9]" title="Use the format GHA-XXXXXXXXX-X" autoComplete="off" required /></label>
                <div className="form-grid">
                  <label>GhanaPostGPS digital address<input value={sellerDetails.ghanaPostGpsAddress} onChange={e => setSellerDetails({...sellerDetails, ghanaPostGpsAddress:e.target.value.toUpperCase()})} required /></label><label>Town / city<input value={sellerDetails.townCity} onChange={e => setSellerDetails({...sellerDetails, townCity:e.target.value})} required /></label>
                  <label>Region<select value={sellerDetails.region} onChange={e => setSellerDetails({...sellerDetails, region:e.target.value})} required><option value="">Select region</option>{["Ahafo","Ashanti","Bono","Bono East","Central","Eastern","Greater Accra","North East","Northern","Oti","Savannah","Upper East","Upper West","Volta","Western","Western North"].map(region => <option key={region} value={region}>{region}</option>)}</select></label><label>Shop location / street address<input value={sellerDetails.shopLocation} onChange={e => setSellerDetails({...sellerDetails, shopLocation:e.target.value})} required /></label>
                  <label>Store name<input value={sellerDetails.storeName} onChange={e => setSellerDetails({...sellerDetails, storeName:e.target.value})} maxLength={100} required /></label><label>Business type<select value={sellerDetails.businessType} onChange={e => setSellerDetails({...sellerDetails, businessType:e.target.value})} required><option value="retail">Retail</option><option value="wholesale">Wholesale</option><option value="suppliers">Suppliers</option><option value="manufacturers">Manufacturers</option></select></label>
                </div>
                <label>Store description<textarea value={sellerDetails.description} onChange={e => setSellerDetails({...sellerDetails, description:e.target.value})} maxLength={1000} rows={3} required /></label>
                <label>Business registration certificate number (optional)<input value={sellerDetails.businessCertificateNumber} onChange={e => setSellerDetails({...sellerDetails, businessCertificateNumber:e.target.value})} maxLength={100} /></label>
                <h3>Identity documents</h3><p className="muted">Required for seller verification. Stored privately, not as public product images. Maximum 15 MB per file.</p>
                <label>Ghana Card — front<input type="file" accept="image/jpeg,image/png,image/webp" required onChange={e => selectSellerDocument("cardFront", e)} /></label>
                <label>Ghana Card — back<input type="file" accept="image/jpeg,image/png,image/webp" required onChange={e => selectSellerDocument("cardBack", e)} /></label>
                <label>Passport-size photo<input type="file" accept="image/jpeg,image/png,image/webp" required onChange={e => selectSellerDocument("passportPhoto", e)} /></label>
                <label className="legal-consent"><input type="checkbox" checked={sellerDetails.sellerConsent} onChange={e => setSellerDetails({...sellerDetails, sellerConsent:e.target.checked})} required /><span>I consent to Kejetia Market using my identity and contact information for seller verification. I understand my seller application will be reviewed before selling is enabled.</span></label>
              </section>}
              <label>Password<input value={form.password} onChange={e => setForm({...form, password:e.target.value})} type="password" minLength={8} autoComplete={mode === "signin" ? "current-password" : "new-password"} required /></label>
                            {mode === "signup" && <section className="legal-consent-panel" aria-labelledby="legal-consent-heading">
                <h3 id="legal-consent-heading">Platform agreements — required</h3>
                <p>Read the full documents before creating your account. The links below open the complete legal information; the key terms are not hidden behind this checkbox.</p>
                <ul className="legal-document-links">
                  <li><Link href="/legal#terms">Read Terms and Conditions</Link> — rules for using Kejetia Market Online Shopping Mall.</li>
                  <li><Link href="/legal#buyer-agreement">Buyer Agreement</Link> — orders, payments, delivery, cancellations and returns.</li>
                  <li><Link href="/legal#seller-agreement">Seller Agreement</Link> — listings, fees, fulfilment, prohibited items and seller responsibilities.</li>
                  <li><Link href="/legal#refunds">Refunds, Returns and Cancellations Policy</Link>.</li>
                  <li><Link href="/legal#privacy">Privacy and Personal Data Policy</Link> — what data is collected and why.</li>
                  <li><Link href="/legal#security">Account and Platform Security Policy</Link>.</li>
                  <li><Link href="/legal#delivery">Delivery and Order Tracking Policy</Link>.</li>
                  <li><Link href="/legal#advertising">Advertising and Promotions Policy</Link>.</li>
                </ul>
                <label className="legal-consent">
                  <input type="checkbox" checked={form.legalConsent} onChange={e => setForm({...form, legalConsent:e.target.checked})} required />
                  <span>I confirm that I have read the Terms and Conditions and agree to them and the agreements and policies applicable to my account type. I understand that my acceptance will be recorded with the policy version and time.</span>
                </label>
              </section>}
              <button className="button button-primary full" disabled={busy || (mode === "signup" && !form.legalConsent)}>{busy ? "Please wait…" : mode === "signin" ? <><LogIn size={16} /> Sign in</> : signupAccountType === "seller" ? "Create seller account & submit application" : "Create buyer account"}</button>
              {message && <div className="form-message" role="status">{message}</div>}
            </form>
          </>}
        </section>
      </div>
    </div>
  </main>;
}
