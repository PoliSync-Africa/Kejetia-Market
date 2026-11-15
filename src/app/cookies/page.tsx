"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { ArrowLeft, Cookie } from "lucide-react";

type Consent = { necessary: true; analytics: boolean; advertising: boolean };
const STORAGE_KEY = "kejetia-cookie-preferences";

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
    try {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(consent));
      window.dispatchEvent(new CustomEvent("kejetia-cookie-preferences-updated", { detail: consent }));
    } catch { /* Preferences may be unavailable in restricted browser contexts. */ }
    setAnalytics(nextAnalytics); setAdvertising(nextAdvertising); setSaved(true);
  }
  return <main className="app-page"><div className="app-shell legal-page">
    <Link className="back-link" href="/"><ArrowLeft size={16}/> Back to shopping</Link>
    <header className="legal-header"><span className="section-kicker"><Cookie size={15}/> PRIVACY CONTROLS</span><h1>Cookie Policy and Preferences</h1><p><strong>Effective date: 15 November 2026</strong></p><p>Choose whether Kejetia Market Online Shopping Mall may use optional analytics and advertising storage in this browser. Your choices are saved on this device and may not sync to other browsers or devices.</p></header>
    <article className="legal-document">
      <section><h2>Essential storage</h2><p>Required for core features such as security, session continuity, cart functionality and remembering your privacy choices. These cannot be switched off here.</p><label style={{display:"flex",alignItems:"center",gap:12,padding:"16px",border:"1px solid #ddd",borderRadius:12,marginTop:12}}><input type="checkbox" checked disabled readOnly/><span><strong>Always active</strong><br/><small>Essential</small></span></label></section>
      <section><h2>Analytics</h2><p>When you enable this optional setting and save your choice, Kejetia Market can record first-party page views for public pages to understand aggregated navigation and performance. Collection excludes account, checkout, order, seller, staff and administrative pages, and it does not send query strings or page fragments. Analytics event records do not store your IP address, account ID, email address or full browser user-agent string. Raw page-view events expire after 90 days; aggregated daily totals may be retained longer for reporting. Visitor counts are estimates of browser sessions, not verified individual people. You can reject or turn off analytics here; that stops future optional collection from this browser. Essential storage remains active so core site functions continue to work.</p><label style={{display:"flex",alignItems:"center",gap:12,padding:"16px",border:"1px solid #ddd",borderRadius:12,marginTop:12}}><input type="checkbox" checked={analytics} onChange={e=>{setAnalytics(e.target.checked);setSaved(false)}}/><span><strong>Allow analytics</strong><br/><small>Optional usage measurement</small></span></label></section>
      <section><h2>Advertising</h2><p>This preference records whether you permit optional advertising storage in this browser. The Analytics & AI Intelligence Centre does not activate advertising pixels or advertising cookies. If advertising measurement or personalisation technologies are added later, they must be separately configured and respect your saved choice and any legal notice or consent requirements. Turning this setting off limits optional advertising storage controlled by Kejetia Market; it does not remove clearly labelled promotional placements.</p><label style={{display:"flex",alignItems:"center",gap:12,padding:"16px",border:"1px solid #ddd",borderRadius:12,marginTop:12}}><input type="checkbox" checked={advertising} onChange={e=>{setAdvertising(e.target.checked);setSaved(false)}}/><span><strong>Allow advertising storage</strong><br/><small>Optional advertising measurement and personalisation</small></span></label></section>
      <section><h2>Change your mind</h2><p>You can return to this page at any time to update your choices. Your selection is stored in this browser and may not automatically sync to other devices. For more information, read our <Link href="/privacy">Privacy Notice</Link>.</p><div style={{display:"flex",flexWrap:"wrap",gap:10,marginTop:16}}><button className="button button-primary" type="button" onClick={()=>save()}>Save my choices</button><button className="button button-dark" type="button" onClick={()=>save(false,false)}>Reject optional cookies</button><button className="button" type="button" onClick={()=>save(true,true)}>Accept all optional cookies</button></div>{saved&&<p role="status" aria-live="polite"><strong>Your cookie preferences have been saved on this device.</strong></p>}</section>
    </article>
  </div></main>;
}
