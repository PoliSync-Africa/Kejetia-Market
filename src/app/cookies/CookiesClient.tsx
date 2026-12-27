"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { ArrowLeft, Cookie } from "lucide-react";

type Consent = { necessary: true; analytics: boolean; advertising: boolean };
const STORAGE_KEY = "kejetia-cookie-preferences";
const DECISION_KEY = "kejetia-cookie-consent-decision";
const MIN_REJECTION_REMINDER_MS = 7 * 24 * 60 * 60 * 1000;
const MAX_REJECTION_REMINDER_MS = 21 * 24 * 60 * 60 * 1000;

function randomRejectionReminderAt(now: number) {
  const range = MAX_REJECTION_REMINDER_MS - MIN_REJECTION_REMINDER_MS;
  return now + MIN_REJECTION_REMINDER_MS + Math.floor(Math.random() * (range + 1));
}

export default function CookiePreferencesPage() {
  const [analytics, setAnalytics] = useState(false);
  const [advertising, setAdvertising] = useState(false);
  const [saved, setSaved] = useState(false);
  useEffect(() => {
    try {
      const raw = window.localStorage.getItem(STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw) as Partial<Consent>;
        setAnalytics(parsed.analytics === true);
        setAdvertising(parsed.advertising === true);
      }
    } catch { /* Ignore unavailable or invalid stored preferences. */ }
  }, []);
  function save(nextAnalytics = analytics, nextAdvertising = advertising) {
    const consent: Consent = { necessary: true, analytics: nextAnalytics, advertising: nextAdvertising };
    const now = Date.now();
    const choice = nextAnalytics && nextAdvertising
      ? "accepted"
      : !nextAnalytics && !nextAdvertising
        ? "rejected"
        : "customized";
    const decision = {
      choice,
      decidedAt: now,
      ...(choice === "rejected" ? { nextReminderAt: randomRejectionReminderAt(now) } : {})
    };
    try {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(consent));
      window.localStorage.setItem(DECISION_KEY, JSON.stringify(decision));
      if (!nextAnalytics) {
        window.localStorage.removeItem("kejetia-analytics-visitor");
        window.sessionStorage.removeItem("kejetia-analytics-session");
      }
      window.dispatchEvent(new CustomEvent("kejetia-cookie-preferences-updated", { detail: consent }));
    } catch { /* Preferences may be unavailable in restricted browser contexts. */ }
    setAnalytics(nextAnalytics); setAdvertising(nextAdvertising); setSaved(true);
  }
  return <main className="app-page"><div className="app-shell legal-page">
    <Link className="back-link" href="/"><ArrowLeft size={16}/> Back to shopping</Link>
    <header className="legal-header"><span className="section-kicker"><Cookie size={15}/> PRIVACY CONTROLS</span><h1>Cookie Policy and Preferences</h1><p><strong>Effective date: 1 November 2026</strong></p><p>This published Cookie Policy explains essential browser storage and the controls available for optional analytics and advertising storage used by Kejetia Online Mall. Your choices are saved on this device and may not sync to other browsers or devices.</p></header>
    <article className="legal-document">
      <section><h2>Essential storage</h2><p>Required for core features such as security, session continuity, saved-item preferences and remembering your privacy choices. These cannot be switched off here.</p><label style={{display:"flex",alignItems:"center",gap:12,padding:"16px",border:"1px solid #ddd",borderRadius:12,marginTop:12}}><input type="checkbox" checked disabled readOnly/><span><strong>Always active</strong><br/><small>Essential</small></span></label></section>
      <section><h2>Analytics</h2><p>Helps understand aggregated use of the site so the platform can improve navigation and performance. This setting records your preference. Optional analytics should only run when configured, the choice is respected by the application, and use is legally permitted.</p><label style={{display:"flex",alignItems:"center",gap:12,padding:"16px",border:"1px solid #ddd",borderRadius:12,marginTop:12}}><input type="checkbox" checked={analytics} onChange={e=>{setAnalytics(e.target.checked);setSaved(false)}}/><span><strong>Allow analytics</strong><br/><small>Optional usage measurement</small></span></label></section>
      <section><h2>Advertising</h2><p>May allow advertising-related storage to help measure campaigns or personalise promotional content where supported and permitted. Disabling this does not necessarily remove advertising; it limits optional advertising storage controlled by this preference. The operator must ensure optional tracking and advertising technologies respect the saved choice where consent is required.</p><label style={{display:"flex",alignItems:"center",gap:12,padding:"16px",border:"1px solid #ddd",borderRadius:12,marginTop:12}}><input type="checkbox" checked={advertising} onChange={e=>{setAdvertising(e.target.checked);setSaved(false)}}/><span><strong>Allow advertising storage</strong><br/><small>Optional advertising measurement and personalisation</small></span></label></section>
      <section><h2>Change your mind</h2><p>You can return to this page at any time to update your choices. Your selection is stored in this browser and may not automatically sync to other devices. For more information, read our <Link href="/privacy">Privacy Notice</Link>.</p><div style={{display:"flex",flexWrap:"wrap",gap:10,marginTop:16}}><button className="button button-primary" type="button" onClick={()=>save()}>Save my choices</button><button className="button button-dark" type="button" onClick={()=>save(false,false)}>Reject optional cookies</button><button className="button" type="button" onClick={()=>save(true,true)}>Accept all optional cookies</button></div>{saved&&<p role="status" aria-live="polite"><strong>Your cookie preferences have been saved on this device.</strong></p>}</section>
    </article>
  </div></main>;
}
