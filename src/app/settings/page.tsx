"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { ArrowLeft, Bell, Eye, Globe2, LockKeyhole, ShieldCheck, SlidersHorizontal, UserRound, AlertTriangle, Trash2, PauseCircle } from "lucide-react";

type Preferences = {
  orderUpdates: boolean; promotions: boolean; sellerUpdates: boolean; wishlistAlerts: boolean;
  profileVisibility: boolean; personalizedRecommendations: boolean; language: "en" | "tw" | "fr";
  currency: "GHS" | "USD" | "NGN" | "KES" | "ZAR"; reducedMotion: boolean;
};
const defaults: Preferences = { orderUpdates: true, promotions: false, sellerUpdates: true, wishlistAlerts: true, profileVisibility: true, personalizedRecommendations: true, language: "en", currency: "GHS", reducedMotion: false };

export default function SettingsPage() {
  const [prefs, setPrefs] = useState<Preferences>(defaults);
  const [photo, setPhoto] = useState<string | null>(null);
  const [signedIn, setSignedIn] = useState(false);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState("");
  const [lifecyclePassword, setLifecyclePassword] = useState("");
  const [deleteConfirmation, setDeleteConfirmation] = useState("");
  const [lifecycleBusy, setLifecycleBusy] = useState(false);
  useEffect(() => {
    fetch("/api/auth/me", { cache: "no-store" }).then(async r => {
      if (!r.ok) return null;
      const data = await r.json(); setSignedIn(true); setPhoto(data.user?.profilePhotoUrl || null);
      if (data.user?.settings) setPrefs(p => ({ ...p, ...Object.fromEntries(Object.entries(data.user.settings).filter(([k]) => k in defaults)) }));
      return data;
    }).catch(() => {}).finally(() => setLoading(false));
  }, []);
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
    <header className="settings-heading"><span className="section-kicker">ACCOUNT PREFERENCES</span><h1>Settings</h1><p>Manage your Kejetia Market account, privacy, notifications, and shopping experience.</p></header>
    {!loading && !signedIn && <div className="settings-card"><h2>Sign in to manage your settings</h2><p>Your preferences are saved securely to your account.</p><Link className="button button-primary" href="/account">Sign in or create account</Link></div>}
    <div className="settings-grid">
      <section className="settings-card"><h2><UserRound size={18}/> Profile & account</h2><p>Keep your account details and profile photo up to date.</p><div className="setting-row"><span className="settings-avatar">{photo ? <img src={photo} alt="Your profile photo"/> : <UserRound size={24}/>}</span><span style={{flex:1}}><strong>Profile photo</strong><small>{photo ? "Your updated photo is active on your account." : "Add a photo to personalize your account."}</small></span><Link href="/account" className="button button-soft">Edit</Link></div><div className="settings-footer"><Link className="button button-soft" href="/account">Account details</Link><Link className="button button-soft" href="/orders">Order history</Link></div></section>
      <section className="settings-card"><h2><Bell size={18}/> Notifications</h2><p>Choose which updates you want to receive.</p>{row("Order and delivery updates","Important payment, dispatch, and delivery status changes.","orderUpdates")}{row("Seller and shop updates","Updates about your shop and seller activity.","sellerUpdates")}{row("Wishlist alerts","Availability and price changes for saved items.","wishlistAlerts")}{row("Promotions and offers","Marketing messages and promotional offers.","promotions")}</section>
      <section className="settings-card"><h2><Eye size={18}/> Privacy & discovery</h2><p>Control personalization and account discoverability.</p>{row("Discoverable profile","Allow your public seller/shop profile to be discovered.","profileVisibility")}{row("Personalized recommendations","Use marketplace activity to tailor product recommendations.","personalizedRecommendations")}<small>Private account details and order records are not made public by these settings.</small></section>
      <section className="settings-card"><h2><Globe2 size={18}/> Region & language</h2><p>Choose the language and display currency for your experience.</p><label className="setting-row"><span><strong>Language</strong><small>Marketplace display language</small></span><select value={prefs.language} disabled={saving || loading || !signedIn} onChange={e => void save({ language: e.target.value as Preferences["language"] })}><option value="en">English</option><option value="tw">Asante Twi</option><option value="fr">Français</option></select></label><label className="setting-row"><span><strong>Currency</strong><small>Preferred price display</small></span><select value={prefs.currency} disabled={saving || loading || !signedIn} onChange={e => void save({ currency: e.target.value as Preferences["currency"] })}><option value="GHS">Ghana cedi (GHS)</option><option value="USD">US dollar (USD)</option><option value="NGN">Nigerian naira (NGN)</option><option value="KES">Kenyan shilling (KES)</option><option value="ZAR">South African rand (ZAR)</option></select></label></section>
      <section className="settings-card"><h2><SlidersHorizontal size={18}/> Accessibility</h2><p>Adjust interface motion to your preference.</p>{row("Reduce interface animations","Reduce non-essential motion where supported.","reducedMotion")}</section>
      <section className="settings-card"><h2><ShieldCheck size={18}/> Security & data</h2><p>Review account access and control your session.</p><div className="setting-row"><span><strong><LockKeyhole size={15}/> Sign-in security</strong><small>Keep your password private and sign out on shared devices.</small></span><Link href="/account" className="button button-soft">Account</Link></div><div className="setting-row"><span><strong>Privacy information</strong><small>Read how account and marketplace data should be handled.</small></span><Link href="/privacy" className="button button-soft">Privacy policy</Link></div><div className="setting-row"><span><strong>Help and support</strong><small>Get help with orders, account access, and seller tools.</small></span><Link href="/help" className="button button-soft">Help centre</Link></div></section>
      <section className="settings-card settings-danger-zone">
        <h2><AlertTriangle size={18}/> Account status & deletion</h2>
        <p>Manage whether your Kejetia Market account remains active. These actions require your current password and sign you out of all sessions.</p>
        <div className="setting-row"><span><strong><PauseCircle size={16}/> Deactivate account</strong><small>Temporarily disable your account. Sign in again to reactivate it. Order and legally required records may be retained.</small></span><button type="button" className="button button-soft" disabled={!signedIn || loading || lifecycleBusy} onClick={() => void accountAction("deactivate")}>Deactivate</button></div>
        <label className="setting-row lifecycle-input"><span><strong>Current password</strong><small>Required to confirm deactivation or deletion.</small></span><input type="password" autoComplete="current-password" value={lifecyclePassword} onChange={e => setLifecyclePassword(e.target.value)} disabled={!signedIn || loading || lifecycleBusy} placeholder="Enter current password"/></label>
        <div className="lifecycle-delete"><h3><Trash2 size={16}/> Request account deletion</h3><p>Your account will be deactivated immediately. Deletion is scheduled after a 30-day grace period; sign in during that period to cancel. Transaction, fraud-prevention, and tax records may be retained where legally required.</p><label><span>Type <strong>DELETE MY ACCOUNT</strong> to confirm</span><input type="text" value={deleteConfirmation} onChange={e => setDeleteConfirmation(e.target.value)} disabled={!signedIn || loading || lifecycleBusy} autoComplete="off" placeholder="DELETE MY ACCOUNT"/></label><button type="button" className="button button-danger" disabled={!signedIn || loading || lifecycleBusy} onClick={() => void accountAction("delete")}>Request account deletion</button></div>
      </section>
    </div>
    {message && <p className="settings-status" role="status">{message}</p>}{saving && <p className="muted">Saving your preferences…</p>}
    <div className="settings-footer"><Link className="button button-soft" href="/">Continue shopping</Link><Link className="button button-primary" href="/account">Manage account</Link></div>
  </main>;
}
