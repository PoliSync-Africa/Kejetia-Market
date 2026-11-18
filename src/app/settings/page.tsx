"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import Image from "next/image";
import { formatGhanaMobileInput, normalizeGhanaMobilePhone } from "@/lib/ghana-mobile";
import { ArrowLeft, Bell, Eye, Globe2, LockKeyhole, ShieldCheck, SlidersHorizontal, UserRound, AlertTriangle, Trash2, PauseCircle, Copy, Share2, Link2 } from "lucide-react";

type DeliveryAddress={fullName:string;phone:string;addressLine1:string;addressLine2:string;city:string;region:string;country:string;};
type Preferences = {
  orderUpdates: boolean; promotions: boolean; sellerUpdates: boolean; wishlistAlerts: boolean;
  profileVisibility: boolean; personalizedRecommendations: boolean; language: "en" | "tw" | "fr";
  currency: "GHS"; reducedMotion: boolean;
};
const defaults: Preferences = { orderUpdates: true, promotions: false, sellerUpdates: true, wishlistAlerts: true, profileVisibility: true, personalizedRecommendations: true, language: "en", currency: "GHS", reducedMotion: false };

function localGhanaPhone(value: unknown) {
  const digits = typeof value === "string" ? value.replace(/\D/g, "") : "";
  if (digits.startsWith("233") && digits.length === 12) return "0" + digits.slice(3);
  return digits.slice(0, 10);
}

export default function SettingsPage() {
  const [prefs, setPrefs] = useState<Preferences>(defaults);
  const [photo, setPhoto] = useState<string | null>(null);
  const [profileId, setProfileId] = useState("");
  const [profileSlug, setProfileSlug] = useState("");
  const [profileLinkMessage, setProfileLinkMessage] = useState("");
  const [signedIn, setSignedIn] = useState(false);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState("");
  const [lifecyclePassword, setLifecyclePassword] = useState("");
  const [deleteConfirmation, setDeleteConfirmation] = useState("");
  const [lifecycleBusy, setLifecycleBusy] = useState(false);
  const [deliveryAddress,setDeliveryAddress]=useState<DeliveryAddress|null>(null);
  const [deliveryDraft,setDeliveryDraft]=useState<DeliveryAddress>({fullName:"",phone:"",addressLine1:"",addressLine2:"",city:"",region:"",country:"Ghana"});
  const [deliveryBusy,setDeliveryBusy]=useState(false);
  const [deliveryMessage,setDeliveryMessage]=useState("");
  const [accountEmail,setAccountEmail]=useState("");
  const [accountPhone,setAccountPhone]=useState("");
  const [phoneVerifiedAt,setPhoneVerifiedAt]=useState<string|null>(null);
  const [phoneChallengeId,setPhoneChallengeId]=useState("");
  const [phoneCode,setPhoneCode]=useState("");
  const [phoneBusy,setPhoneBusy]=useState(false);
  const [phoneMessage,setPhoneMessage]=useState("");
  useEffect(() => {
    fetch("/api/auth/me", { cache: "no-store" }).then(async r => {
      if (!r.ok) return null;
      const data = await r.json();
      if (data?.authenticated !== true || !data.user) return null;
      setSignedIn(true); setPhoto(data.user?.profilePhotoUrl || null); setProfileId(String(data.user?._id || data.user?.id || "")); setAccountEmail(typeof data.user?.email === "string" ? data.user.email : ""); setAccountPhone(localGhanaPhone(data.user?.phone)); setPhoneVerifiedAt(data.user?.phoneVerifiedAt ? String(data.user.phoneVerifiedAt) : null); const profileName = [data.user?.firstName || data.user?.legalFirstName, data.user?.surname || data.user?.legalSurname || data.user?.lastName].filter(Boolean).join(" "); const username = typeof data.user?.username === "string" ? data.user.username.replace(/^@/, "") : ""; const slugSource = profileName || username; setProfileSlug(slugSource.normalize("NFKD").replace(/[\u0300-\u036f]/g, "").toLowerCase().trim().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, ""));
      if (data.user?.settings) setPrefs(p => ({ ...p, ...Object.fromEntries(Object.entries(data.user.settings).filter(([k]) => k in defaults && k !== "currency")), currency: "GHS" }));
      return data;
    }).catch(() => {}).finally(() => setLoading(false));
  }, []);
  async function requestPhoneVerification() {
    if (!normalizeGhanaMobilePhone(accountPhone)) {
      setPhoneMessage("Enter a valid Ghana mobile number, such as 0241234567 or +233241234567.");
      return;
    }
    setPhoneBusy(true); setPhoneMessage("");
    try {
      const response = await fetch("/api/seller/phone-verification/request", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "same-origin",
        cache: "no-store",
        body: JSON.stringify({ email: accountEmail, phone: accountPhone }),
      });
      const data = await response.json().catch(() => ({}));
      if (!response.ok || typeof data.challengeId !== "string") throw new Error(data.error || "Could not send a phone verification code.");
      setPhoneChallengeId(data.challengeId); setPhoneCode("");
      setPhoneMessage(data.message || "Verification code sent.");
    } catch (error) {
      setPhoneMessage(error instanceof Error ? error.message : "Could not send a phone verification code.");
    } finally { setPhoneBusy(false); }
  }
  async function verifyPhoneVerification() {
    if (!phoneChallengeId || !/^\d{6}$/.test(phoneCode)) {
      setPhoneMessage("Enter the six-digit verification code.");
      return;
    }
    setPhoneBusy(true); setPhoneMessage("");
    try {
      const response = await fetch("/api/seller/phone-verification/verify", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "same-origin",
        cache: "no-store",
        body: JSON.stringify({ challengeId: phoneChallengeId, code: phoneCode }),
      });
      const data = await response.json().catch(() => ({}));
      if (!response.ok || data.verified !== true) throw new Error(data.error || "Phone verification failed.");
      setPhoneVerifiedAt(new Date().toISOString());
      setAccountPhone(localGhanaPhone(accountPhone));
      setPhoneChallengeId(""); setPhoneCode("");
      setPhoneMessage("Your phone number has been verified and saved.");
    } catch (error) {
      setPhoneMessage(error instanceof Error ? error.message : "Phone verification failed.");
    } finally { setPhoneBusy(false); }
  }
  async function save(changes: Partial<Preferences>) {
    const next = { ...prefs, ...changes }; setPrefs(next); setSaving(true); setMessage("");
    try {
      const response = await fetch("/api/account/settings", { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify(changes) });
      const data = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(data.error || "Settings could not be saved.");
      setMessage("Settings saved to your account.");
    } catch (error) {
      setPrefs(prefs); setMessage(error instanceof Error ? error.message : "Settings could not be saved.");
    } finally { setSaving(false); }
  }
  function toggle(key: keyof Preferences, value: boolean) { void save({ [key]: value } as Partial<Preferences>); }
  useEffect(()=>{
    fetch("/api/account/delivery-address",{cache:"no-store"}).then(async response=>{
      const data=await response.json().catch(()=>({}));
      if(response.ok&&data.address){setDeliveryAddress(data.address);setDeliveryDraft(data.address);}
    }).catch(()=>{});
  },[]);
  const GHANA_REGIONS=["Ahafo","Ashanti","Bono","Bono East","Central","Eastern","Greater Accra","North East","Northern","Oti","Savannah","Upper East","Upper West","Volta","Western","Western North"];
  async function saveDeliveryAddress(){
    setDeliveryBusy(true);setDeliveryMessage("");
    try{
      const response=await fetch("/api/account/delivery-address",{method:"PUT",headers:{"Content-Type":"application/json"},body:JSON.stringify(deliveryDraft)});
      const data=await response.json().catch(()=>({}));
      if(!response.ok)throw new Error(data.error||"Delivery information could not be saved.");
      setDeliveryAddress(data.address);setDeliveryDraft(data.address);setDeliveryMessage("Saved delivery information updated.");
    }catch(error){setDeliveryMessage(error instanceof Error?error.message:"Delivery information could not be saved.");}
    finally{setDeliveryBusy(false);}
  }
  async function deleteDeliveryAddress(){
    if(!deliveryAddress||!window.confirm("Delete your saved delivery information? Existing orders will keep their original delivery address."))return;
    setDeliveryBusy(true);setDeliveryMessage("");
    try{
      const response=await fetch("/api/account/delivery-address",{method:"DELETE"});
      const data=await response.json().catch(()=>({}));
      if(!response.ok)throw new Error(data.error||"Saved delivery information could not be deleted.");
      setDeliveryAddress(null);setDeliveryDraft({fullName:"",phone:"",addressLine1:"",addressLine2:"",city:"",region:"",country:"Ghana"});setDeliveryMessage("Saved delivery information deleted. Existing orders are unchanged.");
    }catch(error){setDeliveryMessage(error instanceof Error?error.message:"Saved delivery information could not be deleted.");}
    finally{setDeliveryBusy(false);}
  }
  function getProfileLink() {
    return profileId && profileSlug ? `${window.location.origin}/profile/${encodeURIComponent(profileSlug)}` : "";
  }
  async function copyProfileLink() {
    const link = getProfileLink();
    if (!link) { setProfileLinkMessage("Your profile link is not available yet. Refresh and try again."); return; }
    try {
      await navigator.clipboard.writeText(link);
      setProfileLinkMessage("Profile link copied. You can paste it into a message or post.");
    } catch {
      setProfileLinkMessage(link);
    }
  }
  async function shareProfileLink() {
    const link = getProfileLink();
    if (!link) { setProfileLinkMessage("Your profile link is not available yet. Refresh and try again."); return; }
    if (navigator.share) {
      try {
        await navigator.share({ title: "My Kejetia Market Online Shopping Mall profile", text: "Connect with me on Kejetia Market Online Shopping Mall.", url: link });
        setProfileLinkMessage("Profile sharing opened.");
      } catch (error) {
        if (error instanceof Error && error.name !== "AbortError") setProfileLinkMessage("Sharing is unavailable here. Copy your profile link instead.");
      }
    } else {
      await copyProfileLink();
    }
  }
  async function accountAction(action: "deactivate" | "delete") {
    if (!lifecyclePassword) { setMessage("Enter your current password to confirm this action."); return; }
    if (action === "delete" && deleteConfirmation !== "DELETE MY ACCOUNT") { setMessage("Type DELETE MY ACCOUNT exactly to confirm deletion."); return; }
    const promptText = action === "delete" ? "Request account deletion? Your account will be deactivated immediately and scheduled for deletion after a 30-day grace period." : "Deactivate your account now? You will be signed out and can reactivate by signing in again.";
    if (!window.confirm(promptText)) return;
    setLifecycleBusy(true); setMessage("");
    try {
      const response = await fetch("/api/account/settings", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ action, password: lifecyclePassword, ...(action === "delete" ? { confirmation: deleteConfirmation } : {}) }) });
      const data = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(data.error || "Account action could not be completed.");
      setMessage(data.message || "Account settings updated.");
      window.location.assign("/account");
    } catch (error) { setMessage(error instanceof Error ? error.message : "Account action could not be completed."); }
    finally { setLifecycleBusy(false); }
  }
  const row = (title: string, detail: string, key: keyof Preferences) => <label className="setting-row" key={key}><span><strong>{title}</strong><small>{detail}</small></span><input type="checkbox" checked={Boolean(prefs[key])} disabled={saving || loading || !signedIn} onChange={e => toggle(key, e.target.checked)} /></label>;
  return <main className="settings-page">
    <Link href="/account" className="back-link"><ArrowLeft size={16}/> Back to account</Link>
    <header className="settings-heading"><span className="section-kicker">ACCOUNT PREFERENCES</span><h1>Settings</h1><p>Manage your Kejetia Market Online Shopping Mall account, privacy, notifications, and shopping experience.</p></header>
    {!loading && !signedIn && <div className="settings-card"><h2>Sign in to manage your settings</h2><p>Your preferences are saved securely to your account.</p><Link className="button button-primary" href="/account">Sign in or create account</Link></div>}
    <div className="settings-grid">
      {!loading && signedIn && <section className="settings-card"><h2><ShieldCheck size={18}/> Contact verification</h2>
        <p>Email verification is required for your account. Phone verification is optional and can be completed now or later.</p>
        <div className="setting-row"><span><strong>Email address</strong><small>{accountEmail || "No email address on file"}</small></span><span>{accountEmail ? "Required" : "Missing"}</span></div>
        <label className="setting-row"><span><strong>Ghana mobile number</strong><small>{phoneVerifiedAt ? "Verified" : "Not verified"} · Optional</small></span><input type="tel" value={accountPhone} onChange={event => { setAccountPhone(formatGhanaMobileInput(event.target.value)); setPhoneVerifiedAt(null); setPhoneChallengeId(""); setPhoneCode(""); setPhoneMessage(""); }} placeholder="0241234567 or +233241234567" inputMode="tel" pattern="(0[25][0-9]{8}|[+]233[25][0-9]{8}|233[25][0-9]{8})" maxLength={13} autoComplete="tel" disabled={phoneBusy} /></label>
        {!phoneChallengeId ? <button type="button" className="button button-primary" onClick={() => void requestPhoneVerification()} disabled={phoneBusy || !accountEmail}>{phoneBusy ? "Please wait…" : "Send phone verification code"}</button> : <div className="form-stack"><label>Six-digit verification code<input value={phoneCode} onChange={event => setPhoneCode(event.target.value.replace(/\D/g, "").slice(0, 6))} inputMode="numeric" autoComplete="one-time-code" pattern="[0-9]{6}" maxLength={6} /></label><div style={{display:"flex",gap:10,flexWrap:"wrap"}}><button type="button" className="button button-primary" onClick={() => void verifyPhoneVerification()} disabled={phoneBusy || phoneCode.length !== 6}>{phoneBusy ? "Verifying…" : "Verify phone"}</button><button type="button" className="button button-soft" onClick={() => { setPhoneChallengeId(""); setPhoneCode(""); setPhoneMessage("You can verify your phone later from this page."); }} disabled={phoneBusy}>Skip for now</button></div></div>}
        {phoneMessage && <p role="status" className="muted">{phoneMessage}</p>}
      </section>}
      <section className="settings-card"><h2><UserRound size={18}/> Profile & account</h2><p>Keep your account details and profile photo up to date.</p><div className="setting-row"><span className="settings-avatar">{photo ? <Image src={photo} alt="Your profile photo" width={40} height={40} unoptimized /> : <UserRound size={24}/>}</span><span style={{flex:1}}><strong>Profile photo</strong><small>{photo ? "Your updated photo is active on your account." : "Add a photo to personalize your account."}</small></span><Link href="/account" className="button button-soft">Edit</Link></div><div className="settings-footer"><Link className="button button-soft" href="/account">Account details</Link><Link className="button button-soft" href="/orders">Order history</Link></div></section>
      <section className="settings-card"><h2><UserRound size={18}/> Delivery information</h2><p>Save a default delivery address for faster checkout. You can update or delete it at any time; existing orders keep their original delivery details.</p>
        <div className="form-stack"><input placeholder="Full name" value={deliveryDraft.fullName} disabled={!signedIn||loading||deliveryBusy} onChange={e=>setDeliveryDraft({...deliveryDraft,fullName:e.target.value})}/><input placeholder="Phone" value={deliveryDraft.phone} disabled={!signedIn||loading||deliveryBusy} onChange={e=>setDeliveryDraft({...deliveryDraft,phone:e.target.value})}/><input placeholder="Address line 1" value={deliveryDraft.addressLine1} disabled={!signedIn||loading||deliveryBusy} onChange={e=>setDeliveryDraft({...deliveryDraft,addressLine1:e.target.value})}/><input placeholder="Address line 2 (optional)" value={deliveryDraft.addressLine2} disabled={!signedIn||loading||deliveryBusy} onChange={e=>setDeliveryDraft({...deliveryDraft,addressLine2:e.target.value})}/>
        <div className="form-grid"><input placeholder="Town / City" value={deliveryDraft.city} disabled={!signedIn||loading||deliveryBusy} onChange={e=>setDeliveryDraft({...deliveryDraft,city:e.target.value})}/><select aria-label="Region of Ghana" value={deliveryDraft.region} disabled={!signedIn||loading||deliveryBusy} onChange={e=>setDeliveryDraft({...deliveryDraft,region:e.target.value})}><option value="">Select region</option>{GHANA_REGIONS.map(region=><option key={region} value={region}>{region} Region</option>)}</select></div><input value="Ghana" readOnly aria-label="Country"/></div>
        <div className="settings-footer"><button type="button" className="button button-primary" disabled={!signedIn||loading||deliveryBusy} onClick={()=>void saveDeliveryAddress()}>{deliveryBusy?"Saving…":deliveryAddress?"Update saved address":"Save delivery information"}</button>{deliveryAddress&&<button type="button" className="button button-danger" disabled={deliveryBusy} onClick={()=>void deleteDeliveryAddress()}><Trash2 size={16}/> Delete saved address</button>}</div>{deliveryMessage&&<p className="settings-status" role="status">{deliveryMessage}</p>}</section>
      <section className="settings-card"><h2><Link2 size={18}/> Share your profile</h2><p>Make it easy for people to find your Kejetia Market Online Shopping Mall profile. Share your link only with people you trust.</p><div className="profile-share-preview"><span className="profile-share-icon"><UserRound size={22}/></span><span className="profile-share-copy"><strong>Your profile link</strong><small>{profileId ? `${typeof window !== "undefined" ? window.location.origin : "https://kejetiaonlinemall.com"}/profile/${profileSlug}` : "Available when your account has loaded"}</small></span></div><div className="settings-footer"><button type="button" className="button button-soft" onClick={() => void copyProfileLink()} disabled={!signedIn || !profileId}><Copy size={16}/> Copy profile link</button><button type="button" className="button button-primary" onClick={() => void shareProfileLink()} disabled={!signedIn || !profileId}><Share2 size={16}/> Share profile</button></div>{profileLinkMessage && <p className="settings-status" role="status">{profileLinkMessage}</p>}<small>Your public profile page controls what visitors can see. Private account details and order information should never be included in the shared link.</small></section>
      <section className="settings-card"><h2><Bell size={18}/> Notifications</h2><p>Choose which updates you want to receive.</p>{row("Order and delivery updates","Important payment, dispatch, and delivery status changes.","orderUpdates")}{row("Seller and shop updates","Updates about your shop and seller activity.","sellerUpdates")}{row("Wishlist alerts","Availability and price changes for saved items.","wishlistAlerts")}{row("Promotions and offers","Marketing messages and promotional offers.","promotions")}</section>
      <section className="settings-card"><h2><Eye size={18}/> Privacy & discovery</h2><p>Control personalization and account discoverability.</p>{row("Discoverable profile","Allow your public seller/shop profile to be discovered.","profileVisibility")}{row("Personalized recommendations","Use marketplace activity to tailor product recommendations.","personalizedRecommendations")}<small>Private account details and order records are not made public by these settings.</small></section>
      <section className="settings-card"><h2><Globe2 size={18}/> Region & language</h2><p>Kejetia Market Online Shopping Mall uses Ghana cedis (GHS) for all platform prices and payments.</p><label className="setting-row"><span><strong>Language</strong><small>Marketplace display language</small></span><select value={prefs.language} disabled={saving || loading || !signedIn} onChange={e => void save({ language: e.target.value as Preferences["language"] })}><option value="en">English</option><option value="tw">Asante Twi</option><option value="fr">Français</option></select></label><div className="setting-row"><span><strong>Platform currency</strong><small>Fixed currency for all listings, orders, fees, and payments</small></span><strong>GHS — Ghana cedi (₵)</strong></div></section>
      <section className="settings-card"><h2><SlidersHorizontal size={18}/> Accessibility</h2><p>Adjust interface motion to your preference.</p>{row("Reduce interface animations","Reduce non-essential motion where supported.","reducedMotion")}</section>
      <section className="settings-card"><h2><ShieldCheck size={18}/> Security & data</h2><p>Manage your password, device lock, account privacy, and support options.</p><div className="setting-row"><span><strong><LockKeyhole size={15}/> Password & sign-in security</strong><small>Change your account password and sign out other devices.</small></span><Link href="/settings/security" className="button button-soft">Manage password</Link></div><div className="setting-row"><span><strong>Device authenticator & app lock</strong><small>Configure this browser&apos;s local password/PIN or platform authenticator. This is not account-level MFA.</small></span><Link href="/settings/app-lock" className="button button-soft">Device security</Link></div><div className="setting-row"><span><strong>Privacy information</strong><small>Read how account and marketplace data should be handled.</small></span><Link href="/privacy" className="button button-soft">Privacy policy</Link></div><div className="setting-row"><span><strong>Help and support</strong><small>Get help with orders, account access, and seller tools.</small></span><Link href="/help" className="button button-soft">Help centre</Link></div></section>
      <section className="settings-card settings-danger-zone">
        <h2><AlertTriangle size={18}/> Account status & deletion</h2>
        <p>Manage whether your Kejetia Market Online Shopping Mall account remains active. These actions require your current password and sign you out of all sessions.</p>
        <div className="setting-row"><span><strong><PauseCircle size={16}/> Deactivate account</strong><small>Temporarily disable your account. Sign in again to reactivate it. Order and legally required records may be retained.</small></span><button type="button" className="button button-soft" disabled={!signedIn || loading || lifecycleBusy} onClick={() => void accountAction("deactivate")}>Deactivate</button></div>
        <label className="setting-row lifecycle-input"><span><strong>Current password</strong><small>Required to confirm deactivation or deletion.</small></span><input type="password" autoComplete="current-password" value={lifecyclePassword} onChange={e => setLifecyclePassword(e.target.value)} disabled={!signedIn || loading || lifecycleBusy} placeholder="Enter current password"/></label>
        <div className="lifecycle-delete"><h3><Trash2 size={16}/> Request account deletion</h3><p>Your account will be deactivated immediately. Deletion is scheduled after a 30-day grace period; sign in during that period to cancel. Transaction, fraud-prevention, and tax records may be retained where legally required.</p><label><span>Type <strong>DELETE MY ACCOUNT</strong> to confirm</span><input type="text" value={deleteConfirmation} onChange={e => setDeleteConfirmation(e.target.value)} disabled={!signedIn || loading || lifecycleBusy} autoComplete="off" placeholder="DELETE MY ACCOUNT"/></label><button type="button" className="button button-danger" disabled={!signedIn || loading || lifecycleBusy} onClick={() => void accountAction("delete")}>Request account deletion</button></div>
      </section>
    </div>
    {message && <p className="settings-status" role="status">{message}</p>}{saving && <p className="muted">Saving your preferences…</p>}
    <div className="settings-footer"><Link className="button button-soft" href="/">Continue shopping</Link><Link className="button button-primary" href="/account">Manage account</Link></div>
  </main>;
}
