"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { ArrowLeft, Globe2, Check } from "lucide-react";

type Language = "en" | "tw" | "fr";
const options: { value: Language; label: string; native: string; description: string }[] = [
  { value: "en", label: "English", native: "English", description: "Use English throughout supported marketplace screens." },
  { value: "tw", label: "Asante Twi", native: "Twi", description: "Choose Asante Twi where translations are available." },
  { value: "fr", label: "French", native: "Français", description: "Use French throughout supported marketplace screens." }
];

export default function LanguageSettingsPage() {
  const [language, setLanguage] = useState<Language>("en");
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState("");
  useEffect(() => {
    fetch("/api/auth/me", { cache: "no-store" }).then(async response => {
      const data = await response.json().catch(() => ({}));
      if (response.ok && data?.authenticated && data.user?.settings?.language && ["en", "tw", "fr"].includes(data.user.settings.language)) setLanguage(data.user.settings.language);
      else if (!data?.authenticated) setMessage("Sign in to save your language preference.");
    }).catch(() => setMessage("Could not load your saved language preference.")).finally(() => setLoading(false));
  }, []);
  async function save(next: Language) {
    setLanguage(next); setSaving(true); setMessage("");
    try {
      const response = await fetch("/api/account/settings", { method: "PATCH", headers: { "Content-Type": "application/json" }, cache: "no-store", body: JSON.stringify({ language: next }) });
      const data = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(data.error || "Language preference could not be saved.");
      setMessage("Language preference saved to your account.");
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "Language preference could not be saved.");
    } finally { setSaving(false); }
  }
  return <main className="settings-page">
    <Link href="/settings" className="back-link"><ArrowLeft size={16}/> Back to settings</Link>
    <header className="settings-heading"><span className="section-kicker">WORKSPACE PREFERENCES</span><h1><Globe2 size={25} style={{verticalAlign:"-4px"}}/> Language</h1><p>Choose your preferred language for the Kejetia Market workspace.</p></header>
    <section className="settings-card" aria-busy={loading || saving}>
      <h2>Display language</h2>
      <p>Your choice is saved to your account. Some pages may remain in English until their translations are available.</p>
      <div className="form-stack">
        {options.map(option => <label key={option.value} className="setting-row" style={{border:"1px solid var(--line)",borderRadius:12,padding:16,cursor:"pointer"}}>
          <input type="radio" name="workspace-language" value={option.value} checked={language === option.value} disabled={loading || saving} onChange={() => void save(option.value)} />
          <span style={{flex:1}}><strong>{option.label} · {option.native}</strong><small>{option.description}</small></span>
          {language === option.value && <Check size={18} aria-label="Selected"/>}
        </label>)}
      </div>
      {message && <p role="status" className="settings-status">{message}</p>}
      {saving && <p className="muted">Saving preference…</p>}
    </section>
  </main>;
}
