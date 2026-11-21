"use client";

import { useEffect, useState } from "react";
import { CheckCircle2, Eye, Save, ShieldCheck } from "lucide-react";

type Template = { id: string; name: string; description: string; enabled: boolean; isDefault: boolean; version: number };

export default function AdvertisingTemplateControls() {
  const [templates, setTemplates] = useState<Template[]>([]);
  const [reason, setReason] = useState("");
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("Loading template settings…");
  const [error, setError] = useState("");

  async function load() {
    setError("");
    try {
      const response = await fetch("/api/super-admin/advertising/templates", { cache: "no-store" });
      const payload = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(payload.error || "Could not load template settings.");
      setTemplates(Array.isArray(payload.templates) ? payload.templates : []);
      setMessage("");
    } catch (failure) { setError(failure instanceof Error ? failure.message : "Could not load template settings."); }
  }
  useEffect(() => { void load(); }, []);

  function chooseDefault(id: string) {
    setTemplates(current => current.map(item => ({ ...item, isDefault: item.id === id, enabled: item.id === id ? true : item.enabled })));
  }

  async function save() {
    if (reason.trim().length < 10) { setError("Enter an audit reason of at least 10 characters."); return; }
    if (templates.filter(item => item.isDefault).length !== 1) { setError("Choose exactly one default template."); return; }
    if (templates.some(item => item.isDefault && !item.enabled)) { setError("The default template must be enabled."); return; }
    setBusy(true); setError(""); setMessage("");
    try {
      const response = await fetch("/api/super-admin/advertising/templates", { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ templates, reason }) });
      const payload = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(payload.error || "Could not save template settings.");
      setTemplates(payload.templates || templates); setReason(""); setMessage("Template settings saved with an audit record.");
    } catch (failure) { setError(failure instanceof Error ? failure.message : "Template settings could not be saved."); }
    finally { setBusy(false); }
  }

  return <section className="dashboard-card" style={{ marginBottom: 22 }}>
    <div className="card-heading"><ShieldCheck /><div><h2>Promotional banner template governance</h2><p>Enable only approved layouts. Advertisers can edit content and images, but the composition and dimensions remain locked.</p></div></div>
    <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit,minmax(min(100%,240px),1fr))", gap: 12 }}>
      {templates.map(item => <article key={item.id} className="dashboard-card" style={{ padding: 14, border: item.isDefault ? "2px solid var(--color-primary,#f45a00)" : undefined }}>
        <div style={{ height: 110, borderRadius: 10, padding: 14, color: item.id === "seasonal-event" ? "#fff1d6" : "#fff", background: item.id === "seasonal-event" ? "linear-gradient(120deg,#8e0920,#d51f32)" : item.id === "brand-spotlight" ? "linear-gradient(120deg,#fffaf4,#ffd8b5)" : "linear-gradient(120deg,#f45a00,#ffb000)", display: "flex", flexDirection: "column", justifyContent: "space-between", boxSizing: "border-box" }}>
          <small style={{ color: item.id === "brand-spotlight" ? "#b94700" : "inherit" }}>KEJETIA MARKET</small>
          <strong style={{ color: item.id === "brand-spotlight" ? "#182235" : "inherit", fontSize: 18 }}>{item.name.toUpperCase()}</strong>
          <span style={{ fontSize: 11 }}>FIXED PROFESSIONAL LAYOUT</span>
        </div>
        <h3 style={{ marginBottom: 4 }}>{item.name}</h3><p className="muted-copy">{item.description}</p>
        <label style={{ display: "flex", alignItems: "center", gap: 8, margin: "12px 0" }}><input type="checkbox" checked={item.enabled} onChange={event => setTemplates(current => current.map(row => row.id === item.id ? { ...row, enabled: event.target.checked } : row))} /> Enabled for advertisers</label>
        <label style={{ display: "flex", alignItems: "center", gap: 8 }}><input type="radio" name="default-ad-template" checked={item.isDefault} onChange={() => chooseDefault(item.id)} /> Default template</label>
      </article>)}
    </div>
    <label className="field-label" style={{ marginTop: 14 }}>Audit reason (required)<textarea className="form-input" value={reason} onChange={event => setReason(event.target.value)} minLength={10} maxLength={1000} rows={2} placeholder="Explain why template availability or the default is changing." /></label>
    {error && <p className="form-message form-error" role="alert">{error}</p>}
    {message && <p className="form-message" role="status">{message}</p>}
    <button type="button" className="button button-primary" onClick={() => void save()} disabled={busy || templates.length !== 3 || reason.trim().length < 10}><Save size={15} />{busy ? "Saving…" : "Save template controls"}</button>
  </section>;
}
