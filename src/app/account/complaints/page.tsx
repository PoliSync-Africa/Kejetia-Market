"use client";

import { FormEvent, useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ArrowLeft, LifeBuoy, ShieldAlert } from "lucide-react";
import { COMPLAINT_CATEGORIES, validateComplaint } from "@/lib/complaints.mjs";
import { MAX_COMPLAINT_EVIDENCE } from "@/lib/kejetia-assist-rules.mjs";
import { prepareImageFileForUpload } from "@/lib/image-client";

type Complaint = { id: string; category: string; categoryLabel: string; description: string; paymentReference: string; subject: string; status: string; resolutionNote: string; evidenceCount?: number; createdAt: string | null };
type Promotion = { _id: string; name: string; billingStatus: string };

const statusLabels: Record<string, string> = { submitted: "Received", under_review: "Being reviewed", resolved: "Resolved", dismissed: "Closed" };
const emptyForm = { category: "payment_not_confirmed", description: "", paymentReference: "", subject: "", campaignId: "" };

export default function AccountComplaintsPage() {
  const router = useRouter();
  const [items, setItems] = useState<Complaint[] | null>(null);
  const [promotions, setPromotions] = useState<Promotion[]>([]);
  const [form, setForm] = useState(emptyForm);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const [evidence, setEvidence] = useState<Array<{ key: string; name: string }>>([]);
  const [evidenceBusy, setEvidenceBusy] = useState(false);
  const [evidenceNote, setEvidenceNote] = useState("");

  /** Upload one receipt or screenshot to private storage; it is attached when the complaint is sent. */
  async function attachEvidence(file?: File) {
    if (!file) return;
    if (evidence.length >= MAX_COMPLAINT_EVIDENCE) { setEvidenceNote(`Attach at most ${MAX_COMPLAINT_EVIDENCE} photos.`); return; }
    setEvidenceBusy(true); setEvidenceNote("");
    try {
      const body = new FormData();
      body.append("file", await prepareImageFileForUpload(file, "document"));
      const response = await fetch("/api/account/complaints/evidence", { method: "POST", body });
      const payload = await response.json().catch(() => ({}));
      if (!response.ok || typeof payload.key !== "string") { setEvidenceNote(payload.error || "The photo was not attached. Try again, or send the complaint without it."); return; }
      setEvidence(current => [...current, { key: payload.key, name: file.name.slice(0, 60) || "Photo" }]);
    } catch { setEvidenceNote("The photo was not attached. Check your connection and try again."); }
    finally { setEvidenceBusy(false); }
  }

  const load = useCallback(async () => {
    try {
      const response = await fetch("/api/account/complaints", { cache: "no-store" });
      if (response.status === 401) { router.replace("/account?returnTo=%2Faccount%2Fcomplaints"); return; }
      const payload = await response.json().catch(() => ({}));
      if (!response.ok) { setError(payload.error || "Your complaints could not be loaded."); setItems([]); return; }
      setItems(Array.isArray(payload.items) ? payload.items : []);
    } catch { setError("Unable to connect. Please try again."); setItems([]); }
  }, [router]);

  useEffect(() => {
    void load();
    // Promotions are listed only so a payment complaint can point at the right one.
    fetch("/api/advertising/campaigns", { cache: "no-store" })
      .then(response => response.ok ? response.json() : { items: [] })
      .then(payload => setPromotions(Array.isArray(payload?.items) ? payload.items : []))
      .catch(() => setPromotions([]));
  }, [load]);

  async function submit(event: FormEvent) {
    event.preventDefault();
    setMessage(""); setError("");
    const check = validateComplaint(form);
    if (!check.ok) { setError(check.error); return; }
    setBusy(true);
    try {
      const response = await fetch("/api/account/complaints", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ ...form, evidenceKeys: evidence.map(item => item.key) }) });
      const payload = await response.json().catch(() => ({}));
      if (!response.ok) { setError(payload.error || "Your complaint could not be sent. Please try again."); return; }
      setForm(emptyForm);
      setEvidence([]);
      setEvidenceNote("");
      setMessage("Complaint sent. We will review it and reply here and in your notifications.");
      await load();
    } catch { setError("Unable to connect. Please try again."); }
    finally { setBusy(false); }
  }

  const isPayment = form.category === "payment_not_confirmed";
  const needsSubject = ["suspicious_seller", "suspicious_listing", "message_abuse"].includes(form.category);
  return <main className="app-page"><div className="app-shell">
    <Link href="/account" className="back-link"><ArrowLeft size={16} /> My account</Link>
    <header className="page-title"><div><span className="section-kicker">HELP</span><h1>Complaints and reports</h1><p>Tell Kejetia Online Mall about a payment that was not confirmed, a suspicious seller or listing, or an abusive message. You can follow each complaint here.</p></div></header>
    {error && <div className="form-message" role="alert">{error}</div>}
    {message && <div className="form-message" role="status">{message}</div>}

    <section className="dashboard-card" style={{ marginBottom: 22 }}>
      <div className="card-heading"><LifeBuoy /><div><h2>Send a complaint</h2><p>Give the details a person needs to check it. Do not share passwords, PINs or one-time codes.</p></div></div>
      <form onSubmit={submit} style={{ display: "grid", gap: 14 }}>
        <label className="field-label">What is it about?<select value={form.category} onChange={e => setForm({ ...form, category: e.target.value })} disabled={busy}>{Object.entries(COMPLAINT_CATEGORIES).map(([value, label]) => <option key={value} value={value}>{label}</option>)}</select></label>
        {isPayment && <>
          <label className="field-label">Payment reference or mobile money transaction ID<input value={form.paymentReference} onChange={e => setForm({ ...form, paymentReference: e.target.value })} maxLength={120} required disabled={busy} placeholder="From your receipt or payment SMS" /></label>
          {promotions.length > 0 && <label className="field-label">Which promotion did you pay for? (optional)<select value={form.campaignId} onChange={e => setForm({ ...form, campaignId: e.target.value })} disabled={busy}><option value="">Not about a promotion</option>{promotions.map(item => <option key={item._id} value={item._id}>{item.name} · billing {String(item.billingStatus || "").replaceAll("_", " ")}</option>)}</select></label>}
          <small className="muted-copy">Do not pay again. If your receipt checks out, Kejetia Online Mall confirms the payment and places your promotion for you.</small>
        </>}
        {needsSubject && <label className="field-label">Who or what is it about?<input value={form.subject} onChange={e => setForm({ ...form, subject: e.target.value })} maxLength={200} required disabled={busy} placeholder="Shop name, phone number or listing link" /></label>}
        <label className="field-label">What happened?<textarea value={form.description} onChange={e => setForm({ ...form, description: e.target.value })} rows={5} minLength={20} maxLength={2000} required disabled={busy} placeholder={isPayment ? "Amount paid, date and time, and the number or card you paid with" : "Describe what happened, with dates and amounts if any"} /></label>
        <div>
          <label className="field-label" htmlFor="kj-complaint-evidence">Attach a receipt or screenshot (optional, up to {MAX_COMPLAINT_EVIDENCE} photos)</label>
          <input id="kj-complaint-evidence" type="file" accept="image/jpeg,image/png,image/webp" disabled={busy || evidenceBusy || evidence.length >= MAX_COMPLAINT_EVIDENCE} onChange={event => { void attachEvidence(event.target.files?.[0]); event.target.value = ""; }} />
          <small className="muted-copy" style={{ display: "block" }}>Photos are stored privately. Only the Kejetia Online Mall team reviewing your complaint can open them.</small>
          {evidenceBusy && <small role="status" style={{ display: "block" }}>Attaching photo…</small>}
          {evidenceNote && <small role="alert" style={{ display: "block" }}>{evidenceNote}</small>}
          {evidence.length > 0 && <ul className="kj-evidence-list">{evidence.map((item, index) => <li key={item.key}>{item.name}<button type="button" className="text-link" aria-label={`Remove photo ${index + 1}`} onClick={() => setEvidence(current => current.filter(entry => entry.key !== item.key))}>Remove</button></li>)}</ul>}
        </div>
        <div><button className="button button-primary" disabled={busy || evidenceBusy}>{busy ? "Sending…" : "Send complaint"}</button></div>
      </form>
    </section>

    <section className="dashboard-card">
      <div className="card-heading"><ShieldAlert /><div><h2>Your complaints</h2><p>Newest first.</p></div></div>
      {items === null ? <div className="loading-card">Loading your complaints…</div> : items.length === 0 ? <div className="loading-card">You have not sent any complaints.</div> : <div className="advertise-status-list">{items.map(item => <article className="advertise-review-item" key={item.id}><div style={{ minWidth: 0, flex: 1 }}>
        <b>{item.categoryLabel}</b>
        <p style={{ overflowWrap: "anywhere" }}>{item.description}</p>
        {item.paymentReference && <small style={{ display: "block", overflowWrap: "anywhere" }}>Payment reference: {item.paymentReference}</small>}
        {item.subject && <small style={{ display: "block", overflowWrap: "anywhere" }}>About: {item.subject}</small>}
        {Boolean(item.evidenceCount) && <small style={{ display: "block" }}>{item.evidenceCount} photo{item.evidenceCount === 1 ? "" : "s"} attached</small>}
        <small style={{ display: "block" }}>Sent {item.createdAt ? new Date(item.createdAt).toLocaleString() : "—"}</small>
        {item.resolutionNote && <p style={{ marginBottom: 0, overflowWrap: "anywhere" }}><b>Reply from Kejetia Online Mall:</b> {item.resolutionNote}</p>}
      </div><span className={`status-pill status-${item.status}`}>{statusLabels[item.status] || item.status}</span></article>)}</div>}
    </section>
  </div></main>;
}
