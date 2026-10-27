"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { ArrowLeft, Cookie } from "lucide-react";

type Choices = { analytics: boolean; personalization: boolean; marketing: boolean };
const defaults: Choices = { analytics: false, personalization: false, marketing: false };

export default function CookiePreferencesPage() {
  const [choices, setChoices] = useState<Choices>(defaults);
  const [saved, setSaved] = useState(false);
  useEffect(() => {
    try {
      const stored = window.localStorage.getItem("kejetia-cookie-preferences");
      if (stored) setChoices({ ...defaults, ...JSON.parse(stored) });
    } catch {}
  }, []);
  function save(next: Choices) {
    setChoices(next);
    try { window.localStorage.setItem("kejetia-cookie-preferences", JSON.stringify({ ...next, savedAt: new Date().toISOString(), version: 1 })); } catch {}
    setSaved(true);
  }
  return <main className="settings-page">
    <Link href="/" className="back-link"><ArrowLeft size={16}/> Kejetia Market Online Shopping Mall</Link>
    <header className="settings-heading"><span className="section-kicker"><Cookie size={15}/> PRIVACY CONTROLS</span><h1>Cookie preferences</h1><p>Manage optional browser storage preferences separately from account management.</p></header>
    <section className="settings-card"><h2>Essential storage</h2><p>Required storage may be used for core site functions such as security, session continuity, and shopping cart operation. It cannot be switched off from this panel.</p>
      {([{key:"analytics",title:"Analytics",detail:"Allow optional measurement that helps us understand how the site is used."},{key:"personalization",title:"Personalization",detail:"Allow optional storage used to remember preferences and tailor the shopping experience."},{key:"marketing",title:"Marketing",detail:"Allow optional storage for measuring and managing promotional campaigns."}] as const).map(item=><label className="setting-row" key={item.key}><span><strong>{item.title}</strong><small>{item.detail}</small></span><input type="checkbox" checked={choices[item.key]} onChange={e=>{setChoices(old=>({...old,[item.key]:e.target.checked}));setSaved(false);}}/></label>)}
      <div className="settings-footer"><button className="button button-primary" onClick={()=>save(choices)}>Save preferences</button><button className="button button-soft" onClick={()=>save(defaults)}>Reject optional cookies</button><button className="button button-soft" onClick={()=>save({analytics:true,personalization:true,marketing:true})}>Accept optional cookies</button></div>
      {saved && <p role="status" className="form-message">Your choices have been saved in this browser.</p>}
      <p>These controls record your choices in this browser. They do not by themselves change server-side tracking; optional tracking must also respect these choices in the application.</p>
      <Link href="/privacy">Read the Privacy Notice</Link>
    </section>
  </main>;
}
