"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { ArrowLeft, Check, Globe2 } from "lucide-react";

type Language = "en" | "tw" | "fr";
type AuthResponse = { authenticated?: boolean; user?: { settings?: { language?: unknown } } };
const options: { value: Language; label: string; native: string; description: string }[] = [
  { value: "en", label: "English", native: "English", description: "Use English across the translated storefront and supported marketplace screens." },
  { value: "tw", label: "Asante Twi", native: "Twi", description: "Use Asante Twi across the translated storefront and supported marketplace screens." },
  { value: "fr", label: "French", native: "Français", description: "Use French across the translated storefront and supported marketplace screens." }
];
const isLanguage = (value: unknown): value is Language => value === "en" || value === "tw" || value === "fr";

export default function LanguageSettingsPage() {
  const [language, setLanguage] = useState<Language>("en");
  const [authenticated, setAuthenticated] = useState(false);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState("");

  useEffect(() => {
    let active = true;
    fetch("/api/auth/me", { cache: "no-store" })
      .then(async response => {
        const data = await response.json().catch(() => ({})) as AuthResponse;
        if (!active) return;
        const signedIn = response.ok && data.authenticated === true;
        setAuthenticated(signedIn);
        if (signedIn && isLanguage(data.user?.settings?.language)) setLanguage(data.user.settings.language);
        else if (!signedIn) setMessage("Sign in to load and save your language preference.");
      })
      .catch(() => { if (active) setMessage("Could not load your account language preference. Please try again."); })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, []);

  async function save(next: Language) {
    const previous = language;
    setLanguage(next);
    setSaving(true);
    setMessage("");
    try {
      const response = await fetch("/api/account/settings", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        cache: "no-store",
        body: JSON.stringify({ language: next })
      });
      const data = await response.json().catch(() => ({})) as { error?: string };
      if (!response.ok) throw new Error(data.error || "Language preference could not be saved.");
      try { window.localStorage.setItem("kejetia-language", next); } catch {}
      document.documentElement.lang = next === "tw" ? "tw-GH" : next;
      window.dispatchEvent(new CustomEvent("kejetia:language-change", { detail: next }));
      setMessage("Language preference saved to your account.");
    } catch (error) {
      setLanguage(previous);
      setMessage(error instanceof Error ? error.message : "Language preference could not be saved.");
    } finally {
      setSaving(false);
    }
  }

  return <main className="settings-page">
    <Link href="/settings" className="back-link"><ArrowLeft size={16}/> Back to settings</Link>
    <header className="settings-heading"><span className="section-kicker">WORKSPACE PREFERENCES</span><h1><Globe2 size={25} style={{verticalAlign:"-4px"}}/> Language</h1><p>Choose English, Asante Twi or French for the translated Kejetia Market storefront.</p></header>
    <section className="settings-card" aria-busy={loading || saving}>
      <h2>Display language</h2>
      <p>Your choice is saved to your account. The storefront, filters, key shopping controls and product details are translated. Some specialist account and policy pages may still display English.</p>
      {!loading && !authenticated && <p role="status" className="settings-status">Sign in to save your language preference.</p>}
      <div className="form-stack">
        {options.map(option => <label key={option.value} className="setting-row" style={{border:"1px solid var(--line)",borderRadius:12,padding:16,cursor:authenticated ? "pointer" : "not-allowed",opacity:authenticated ? 1 : 0.7}}>
          <input type="radio" name="workspace-language" value={option.value} checked={language === option.value} disabled={loading || saving || !authenticated} onChange={() => void save(option.value)} />
          <span style={{flex:1}}><strong>{option.label} · {option.native}</strong><small>{option.description}</small></span>
          {language === option.value && <Check size={18} aria-label="Selected"/>}
        </label>)}
      </div>
      {message && <p role="status" className="settings-status">{message}</p>}
      {saving && <p className="muted">Saving preference…</p>}
    </section>
  </main>;
}
