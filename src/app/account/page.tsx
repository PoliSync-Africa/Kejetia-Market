"use client";

import { ChangeEvent, FormEvent, useEffect, useRef, useState } from "react";
import MarketplaceImage from "@/components/MarketplaceImage";
import Link from "next/link";
import { canReviewAdvertising, canManageStaff } from "@/lib/role-permissions.mjs";
import { ArrowLeft, Camera, Copy, Share2, LogIn, LogOut, ShoppingBag, ShieldCheck, Store, UserRound, Megaphone } from "lucide-react";

type BusinessType = "retail" | "wholesale" | "suppliers" | "manufacturers";
type User = { _id?: string; id?: string; firstName: string; surname: string; email?: string | null; phone?: string | null; role: string; staffPermissions?: string[]; sellerStatus?: string; advertiserAccount?: boolean; businessType?: BusinessType | null; profilePhotoUrl?: string | null };

export default function AccountPage() {
  const [mode, setMode] = useState<"signin" | "signup">("signin");
  const [accountType, setAccountType] = useState<"buyer" | "seller">("buyer");
  const [form, setForm] = useState({ firstName: "", surname: "", identifier: "", email: "", phone: "", password: "", dateOfBirth: "", ghanaCardNumber: "", businessType: "retail" as BusinessType, sellerConsent: false, legalConsent: false });
  const [user, setUser] = useState<User | null>(null);
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);
  const [photoBusy, setPhotoBusy] = useState(false);
  const [profileLinkMessage, setProfileLinkMessage] = useState("");
  const [pendingPhoto, setPendingPhoto] = useState<string | null>(null);
  const photoInput = useRef<HTMLInputElement>(null);

  useEffect(() => {
    fetch("/api/auth/me", { cache: "no-store" }).then(async (r) => r.ok ? (await r.json()).user : null).then(setUser).catch(() => {});
  }, []);

  async function syncGuestCart() {
    try {
      const raw = window.localStorage.getItem("kejetia-market-cart");
      const parsed: unknown = raw ? JSON.parse(raw) : {};
      if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) return;
      for (const [productId, quantity] of Object.entries(parsed as Record<string, unknown>)) {
        if (!/^[a-f\\d]{24}$/i.test(productId) || !Number.isInteger(quantity) || Number(quantity) < 1) continue;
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
  async function submit(event: FormEvent) {
    event.preventDefault();
    setBusy(true); setMessage("");
    const endpoint = mode === "signin" ? "/api/auth/signin" : "/api/auth/signup";
    const payload = mode === "signin"
      ? { identifier: form.identifier, password: form.password }
      : { firstName: form.firstName, surname: form.surname, email: form.email, phone: form.phone, password: form.password, accountType, businessType: accountType === "seller" ? form.businessType : undefined, dateOfBirth: accountType === "seller" ? form.dateOfBirth : undefined, ghanaCardNumber: accountType === "seller" ? form.ghanaCardNumber : undefined, sellerConsent: accountType === "seller" ? form.sellerConsent : undefined, legalConsent: form.legalConsent, legalVersion: "2026-10-27" };

    const response = await fetch(endpoint, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(payload) });
    const data = await response.json().catch(() => ({}));
    setBusy(false);
    if (!response.ok) { setMessage(data.error || "Unable to complete the request."); return; }
    setUser(data.user);
    await syncGuestCart();
    if (mode === "signin" && data.user?.advertiserAccount) { window.location.assign("/advertise"); return; }
    setMessage((current) => current || data.message || "Welcome to Kejetia Market Online Shopping Mall.");
  }

  async function selectProfilePhoto(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    event.target.value = "";
    if (!file || !user) return;
    if (!file.type.startsWith("image/")) { setMessage("Choose a photo image file."); return; }
    if (file.size > 15 * 1024 * 1024) { setMessage("Choose a photo smaller than 15 MB. It will be resized and optimized before saving."); return; }
    setPhotoBusy(true); setMessage("");
    try {
      const dataUrl = await new Promise<string>((resolve, reject) => {
        const url = URL.createObjectURL(file);
        const img = new Image();
        img.onload = () => {
          URL.revokeObjectURL(url);
          const sourceWidth = img.naturalWidth;
          const sourceHeight = img.naturalHeight;
          if (!sourceWidth || !sourceHeight) {
            reject(new Error("The selected file does not contain a readable photo."));
            return;
          }

          // Standardize all browser-readable photo formats as a centered square JPEG.
          const cropSize = Math.min(sourceWidth, sourceHeight);
          const sourceX = (sourceWidth - cropSize) / 2;
          const sourceY = (sourceHeight - cropSize) / 2;
          const canvas = document.createElement("canvas");
          canvas.width = 512;
          canvas.height = 512;
          const ctx = canvas.getContext("2d");
          if (!ctx) {
            reject(new Error("Image processing is unavailable."));
            return;
          }
          ctx.imageSmoothingEnabled = true;
          ctx.imageSmoothingQuality = "high";
          ctx.drawImage(img, sourceX, sourceY, cropSize, cropSize, 0, 0, 512, 512);
          resolve(canvas.toDataURL("image/jpeg", 0.85));
        };
        img.onerror = () => {
          URL.revokeObjectURL(url);
          reject(new Error("This photo format could not be opened by your browser. Try saving the picture as JPEG or PNG and upload it again."));
        };
        img.src = url;
      });
      setPendingPhoto(dataUrl);
      setMessage("Photo prepared as a square 512 × 512 JPEG. Preview it, then save to apply it or cancel to keep your current photo.");
    } catch (error) { setMessage(error instanceof Error ? error.message : "Could not prepare this photo."); }
    finally { setPhotoBusy(false); }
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
    await fetch("/api/auth/signout", { method: "POST" });
    setUser(null); setMessage("You have been signed out.");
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
          {user ? <>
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
              <Link className="button button-soft" href="/settings">Settings</Link>
              {(user.role === "buyer" || user.role === "seller") && <Link className="button button-soft" href="/advertise"><Megaphone size={16} /> Business &amp; advertising portal</Link>}
              {canManageStaff(user.role) && <><Link className="button button-soft" href="/admin/staff"><ShieldCheck size={16} /> Staff access</Link><Link className="button button-soft" href="/admin/advertising"><Megaphone size={16} /> Advertising review</Link></>}
              {canReviewAdvertising(user.role, user.staffPermissions) && user.role !== "super_admin" && <Link className="button button-soft" href="/admin/advertising"><ShieldCheck size={16} /> Advertising review</Link>}
              {user.role === "seller" && <Link className="button button-soft" href="/seller"><Store size={16} /> Seller Centre</Link>}{user.role === "buyer" && <Link className="button button-soft" href="/seller"><Store size={16} /> Apply to become a seller</Link>}
              <button className="button button-dark" onClick={signOut}><LogOut size={16} /> Sign out</button>
            </div>
          </> : <>
            <div className="auth-switch">
              <button className={mode === "signin" ? "active" : ""} onClick={() => setMode("signin")}>Sign in</button>
              <button className={mode === "signup" ? "active" : ""} onClick={() => setMode("signup")}>Create account</button>
            </div>
            <h2>{mode === "signin" ? "Welcome back" : "Create your account"}</h2>
            <p className="muted">{mode === "signin" ? "Use your email or phone and password." : "Start shopping or apply to become a seller."}</p>

            <form className="form-stack" onSubmit={submit}>
              {mode === "signup" && <div className="form-grid">
                <label>First name<input value={form.firstName} onChange={e => setForm({...form, firstName:e.target.value})} autoComplete="given-name" required /></label>
                <label>Surname<input value={form.surname} onChange={e => setForm({...form, surname:e.target.value})} autoComplete="family-name" required /></label>
              </div>}
              {mode === "signin" ? <label>Email or phone<input value={form.identifier} onChange={e => setForm({...form, identifier:e.target.value})} autoComplete="username" required /></label> : <div className="form-grid">
                <label>Email<input value={form.email} onChange={e => setForm({...form, email:e.target.value})} type="email" autoComplete="email" /></label>
                <label>Phone<input value={form.phone} onChange={e => setForm({...form, phone:e.target.value})} autoComplete="tel" /></label>
              </div>}
              <label>Password<input value={form.password} onChange={e => setForm({...form, password:e.target.value})} type="password" minLength={8} autoComplete={mode === "signin" ? "current-password" : "new-password"} required /></label>
              {mode === "signup" && <div className="account-type">
                <span>Account type</span>
                <button type="button" className={accountType === "buyer" ? "selected" : ""} onClick={() => setAccountType("buyer")}><ShoppingBag size={15} /> Buyer</button>
                <button type="button" className={accountType === "seller" ? "selected" : ""} onClick={() => setAccountType("seller")}><Store size={15} /> Seller</button>
              </div>}
              {mode === "signup" && accountType === "seller" && <section className="seller-signup-verification">
                <h3>Seller business and identity verification</h3>
                <label>Business type<select value={form.businessType} onChange={e => setForm({...form, businessType: e.target.value as BusinessType})} required><option value="retail">Retail</option><option value="wholesale">Wholesale</option><option value="suppliers">Suppliers</option><option value="manufacturers">Manufacturers</option></select></label>
                <p>Seller accounts require a legal date of birth and Ghana Card number for identity checks. Selling remains locked until your full seller profile is reviewed.</p>
                <label>Date of birth<input type="date" value={form.dateOfBirth} onChange={e => setForm({...form, dateOfBirth:e.target.value})} max={new Date().toISOString().slice(0,10)} required /></label>
                <label>Ghana Card number<input value={form.ghanaCardNumber} onChange={e => setForm({...form, ghanaCardNumber:e.target.value.toUpperCase()})} placeholder="GHA-XXXXXXXXX-X" pattern="GHA-[0-9]{9}-[0-9]" title="Use the format GHA-XXXXXXXXX-X" autoComplete="off" required /></label>
                <label className="seller-consent"><input type="checkbox" checked={form.sellerConsent} onChange={e => setForm({...form, sellerConsent:e.target.checked})} required /><span>I confirm these details are accurate and consent to their use for seller identity verification and fraud prevention.</span></label>
                <p className="seller-security-note"><ShieldCheck size={15}/> Security: use a unique password of at least 8 characters. Never share your password or one-time codes. Do not upload Ghana Card images as public product photos.</p>
              </section>}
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
              <button className="button button-primary full" disabled={busy || (mode === "signup" && !form.legalConsent)}>{busy ? "Please wait…" : mode === "signin" ? <><LogIn size={16} /> Sign in</> : "Create account"}</button>
              {message && <div className="form-message" role="status">{message}</div>}
            </form>
          </>}
        </section>
      </div>
    </div>
  </main>;
}
