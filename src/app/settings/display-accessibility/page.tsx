"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { ArrowLeft, Sun, Moon, Monitor, Minus, Plus, PlaySquare, Contrast, Accessibility, Hand, PauseCircle, RotateCcw, Check } from "lucide-react";

type DisplayMode = "light" | "dark" | "system";
type DisplayPrefs = { displayMode: DisplayMode; textScale: number; reducedMotion: boolean; highContrast: boolean; screenReader: boolean; largeTargets: boolean; pauseAutoplay: boolean };
const defaults: DisplayPrefs = { displayMode: "light", textScale: 100, reducedMotion: false, highContrast: false, screenReader: false, largeTargets: false, pauseAutoplay: false };

function applyPreferences(prefs: DisplayPrefs) {
  if (typeof document === "undefined") return;
  const root = document.documentElement;
  root.dataset.kmDisplay = prefs.displayMode;
  root.style.setProperty("--km-text-scale", String(prefs.textScale / 100));
  root.classList.toggle("km-reduce-motion", prefs.reducedMotion);
  root.classList.toggle("km-high-contrast", prefs.highContrast);
  root.classList.toggle("km-large-targets", prefs.largeTargets);
  root.classList.toggle("km-pause-autoplay", prefs.pauseAutoplay);
  root.classList.toggle("km-screen-reader", prefs.screenReader);
  document.querySelectorAll<HTMLVideoElement>("video[autoplay]").forEach((video) => {
    if (prefs.pauseAutoplay) video.pause();
    else void video.play().catch(() => undefined);
  });
}

export default function DisplayAccessibilityPage() {
  const [prefs, setPrefs] = useState<DisplayPrefs>(defaults);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [signedIn, setSignedIn] = useState(false);
  const [message, setMessage] = useState("");

  useEffect(() => {
    let active = true;
    const applyLocalPreferences = () => {
      try {
        const stored = localStorage.getItem("km-display-accessibility");
        if (stored && active) {
          const saved = JSON.parse(stored);
          const next: DisplayPrefs = {
            displayMode: ["light", "dark", "system"].includes(saved.displayMode) ? saved.displayMode : defaults.displayMode,
            textScale: typeof saved.textScale === "number" ? Math.min(150, Math.max(80, saved.textScale)) : defaults.textScale,
            reducedMotion: Boolean(saved.reducedMotion), highContrast: Boolean(saved.highContrast), screenReader: Boolean(saved.screenReader), largeTargets: Boolean(saved.largeTargets), pauseAutoplay: Boolean(saved.pauseAutoplay),
          };
          setPrefs(next);
          applyPreferences(next);
        }
      } catch {}
    };
    fetch("/api/auth/me", { cache: "no-store" }).then(async response => {
      if (!response.ok) {
        applyLocalPreferences();
        return;
      }
      const data = await response.json();
      if (!active) return;
      if (data?.authenticated !== true || !data.user) {
        applyLocalPreferences();
        return;
      }
      setSignedIn(true);
      const saved = data.user?.settings || {};
      const next: DisplayPrefs = {
        displayMode: ["light", "dark", "system"].includes(saved.displayMode) ? saved.displayMode : defaults.displayMode,
        textScale: typeof saved.textScale === "number" ? Math.min(150, Math.max(80, saved.textScale)) : defaults.textScale,
        reducedMotion: typeof saved.reducedMotion === "boolean" ? saved.reducedMotion : defaults.reducedMotion,
        highContrast: typeof saved.highContrast === "boolean" ? saved.highContrast : defaults.highContrast,
        screenReader: typeof saved.screenReader === "boolean" ? saved.screenReader : defaults.screenReader,
        largeTargets: typeof saved.largeTargets === "boolean" ? saved.largeTargets : defaults.largeTargets,
        pauseAutoplay: typeof saved.pauseAutoplay === "boolean" ? saved.pauseAutoplay : defaults.pauseAutoplay,
      };
      setPrefs(next);
      applyPreferences(next);
    }).catch(() => {}).finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, []);

  async function save(next: DisplayPrefs, showMessage = true) {
    setPrefs(next);
    applyPreferences(next);
    setSaving(true);
    setMessage("");
    try {
      if (signedIn) {
        const response = await fetch("/api/account/settings", { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify(next) });
        const data = await response.json().catch(() => ({}));
        if (!response.ok) throw new Error(data.error || "Preferences could not be saved.");
      }
      try { localStorage.setItem("km-display-accessibility", JSON.stringify(next)); } catch {}
      if (showMessage) setMessage(signedIn ? "Your display and accessibility preferences have been saved." : "Preferences applied on this device. Sign in to sync them to your account.");
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "Preferences could not be saved.");
    } finally { setSaving(false); }
  }

  function update(changes: Partial<DisplayPrefs>) { void save({ ...prefs, ...changes }); }
  function reset() { void save(defaults); }

  return <main className="display-accessibility-page">
    <Link href="/" className="display-accessibility-back"><ArrowLeft size={19}/> Back to marketplace</Link>
    <header className="display-accessibility-heading">
      <div><span className="section-kicker">PERSONALIZE YOUR EXPERIENCE</span><h1>Display &amp; Accessibility</h1><p>Make Kejetia Market Online Shopping Mall easier and more comfortable to use.</p></div>
      <div className="display-brand-mark" aria-label="Kejetia Market">K<span>Market</span></div>
    </header>

    <section className="display-card">
      <div className="display-card-heading"><div><h2>Display</h2><p>Choose how the marketplace looks on your device.</p></div></div>
      <div className="display-mode-options" role="group" aria-label="Display mode">
        {([{value:"light",label:"Light",detail:"Clean and bright",Icon:Sun},{value:"dark",label:"Dark",detail:"Easy on the eyes",Icon:Moon},{value:"system",label:"System",detail:"Match your device",Icon:Monitor}] as const).map(({value,label,detail,Icon}) => <button type="button" key={value} className={prefs.displayMode===value?"display-mode-choice selected": "display-mode-choice"} aria-pressed={prefs.displayMode===value} onClick={() => update({displayMode:value})}><Icon size={31}/><strong>{label}</strong><small>{detail}</small>{prefs.displayMode===value&&<Check className="display-mode-check" size={17}/>}</button>)}
      </div>
    </section>

    <section className="display-card">
      <div className="display-card-heading display-text-heading"><div><h2>Text size</h2><p>Adjust text size across supported marketplace screens.</p></div><strong>{prefs.textScale}%</strong></div>
      <div className="display-text-controls"><button type="button" aria-label="Decrease text size" disabled={prefs.textScale<=80} onClick={() => update({textScale:Math.max(80,prefs.textScale-10)})}><Minus size={19}/></button><input aria-label="Text size" type="range" min="80" max="150" step="10" value={prefs.textScale} onChange={e=>update({textScale:Number(e.target.value)})}/><button type="button" aria-label="Increase text size" disabled={prefs.textScale>=150} onClick={() => update({textScale:Math.min(150,prefs.textScale+10)})}><Plus size={19}/></button></div>
      <div className="display-text-preview" style={{fontSize:`calc(15px * ${prefs.textScale / 100})`}}>This is a sample text. It previews how text will appear across supported Kejetia Online Mall screens.</div>
    </section>

    <section className="display-card display-switch-card">
      <PreferenceSwitch title="Reduce motion" detail="Limit animations and moving effects." checked={prefs.reducedMotion} onChange={value=>update({reducedMotion:value})} icon={<PlaySquare size={24}/>}/>
      <PreferenceSwitch title="High contrast" detail="Increase contrast for text, borders and controls." checked={prefs.highContrast} onChange={value=>update({highContrast:value})} icon={<Contrast size={24}/>}/>
    </section>

    <section className="display-card">
      <div className="display-card-heading"><div><h2>Accessibility</h2><p>Tools to make shopping easier for everyone.</p></div></div>
      <div className="display-switch-card display-switch-card-inner">
        <PreferenceSwitch title="Enhanced reading & focus cues" detail="Make keyboard focus and important links easier to identify." checked={prefs.screenReader} onChange={value=>update({screenReader:value})} icon={<Accessibility size={24}/>}/>
        <PreferenceSwitch title="Larger touch targets" detail="Make buttons and controls easier to tap." checked={prefs.largeTargets} onChange={value=>update({largeTargets:value})} icon={<Hand size={24}/>}/>
        <PreferenceSwitch title="Pause autoplaying media" detail="Reduce automatic movement in supported carousels and media." checked={prefs.pauseAutoplay} onChange={value=>update({pauseAutoplay:value})} icon={<PauseCircle size={24}/>}/>
      </div>
    </section>

    <section className="display-card display-preview-card">
      <h2>Preview</h2>
      <p>Use the text sample above to preview your display settings. Real product cards will appear here once approved sellers publish listings.</p>
    </section>

    {!signedIn && !loading && <p className="display-signin-note">You can preview preferences on this device. <Link href="/account">Sign in</Link> to sync them to your account.</p>}
    {message && <p className="settings-status" role="status">{message}</p>}
    {loading && <p className="muted" role="status">Loading your preferences…</p>}
    <div className="display-actions"><button type="button" className="display-reset-button" disabled={saving} onClick={reset}><RotateCcw size={16}/> Reset</button><button type="button" className="display-save-button" disabled={saving||loading} onClick={()=>void save(prefs)}>{saving?"Saving…":"Save preferences"}</button></div>
  </main>;
}

function PreferenceSwitch({title,detail,checked,onChange,icon}:{title:string;detail:string;checked:boolean;onChange:(value:boolean)=>void;icon:React.ReactNode}) {
  return <label className="display-preference-row"><span className="display-preference-icon" aria-hidden="true">{icon}</span><span className="display-preference-copy"><strong>{title}</strong><small>{detail}</small></span><input type="checkbox" checked={checked} onChange={event=>onChange(event.target.checked)} aria-label={title}/></label>;
}
