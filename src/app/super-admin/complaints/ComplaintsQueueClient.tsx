"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { ArrowLeft, LifeBuoy, RefreshCw, ShieldAlert } from "lucide-react";

type Person = { id: string; name: string; phone: string | null; email: string | null; role: string } | null;
type Complaint = { id: string; category: string; categoryLabel: string; description: string; paymentReference: string; subject: string; status: string; resolutionNote: string; evidenceCount?: number; reporter: Person; targetAccount: Person; campaign: { id: string; name: string; status: string; billingStatus: string; price: number | null; paymentReference: string } | null; createdAt: string | null };
type Payload = { items: Complaint[]; counts: Record<string, number>; pagination: { page: number; total: number; totalPages: number } };

const date = (value: string | null) => value ? new Date(value).toLocaleString() : "—";

export default function ComplaintsQueueClient() {
  const [data, setData] = useState<Payload | null>(null);
  const [status, setStatus] = useState("open");
  const [page, setPage] = useState(1);
  const [message, setMessage] = useState("Loading complaints…");
  const [busy, setBusy] = useState("");
  const [notes, setNotes] = useState<Record<string, string>>({});
  const [links, setLinks] = useState<Record<string, string>>({});

  const load = useCallback(async () => {
    try {
      const response = await fetch(`/api/super-admin/complaints?status=${encodeURIComponent(status)}&page=${page}`, { cache: "no-store" });
      const payload = await response.json().catch(() => ({}));
      if (!response.ok) { setData(null); setMessage(payload.error || "Complaints could not be loaded. Complete recent MFA verification and retry."); return; }
      setData(payload as Payload); setMessage("");
    } catch { setData(null); setMessage("Could not reach the complaints service. Try refreshing."); }
  }, [status, page]);
  useEffect(() => { void load(); }, [load]);

  async function decide(item: Complaint, next: "under_review" | "resolved" | "dismissed") {
    const note = (notes[item.id] || "").trim();
    if (note.length < 10) { setMessage("Write a note of at least 10 characters. The user sees it."); return; }
    setBusy(item.id);
    try {
      const response = await fetch("/api/super-admin/complaints", { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ id: item.id, status: next, note, targetAccountId: (links[item.id] || "").trim() }) });
      const payload = await response.json().catch(() => ({}));
      if (!response.ok) { setMessage(payload.error || "The complaint could not be updated."); return; }
      setNotes(current => ({ ...current, [item.id]: "" }));
      setMessage(`Complaint marked ${String(payload.status).replaceAll("_", " ")} and the user was notified.`);
      await load();
    } catch { setMessage("Update failed. Refresh and check the complaint before retrying."); }
    finally { setBusy(""); }
  }

  return <main className="app-page admin-dashboard-orange"><div className="app-shell">
    <Link href="/super-admin" className="back-link"><ArrowLeft size={16} /> Super Admin Control Centre</Link>
    <header className="page-title"><div><span className="section-kicker">SUPER ADMIN / TRUST &amp; SAFETY</span><h1>Complaints and payment assistance</h1><p>Review what users report from their accounts. For a payment that Paystack did not confirm, check the evidence here, then confirm it on the promotion in the advertising control centre.</p></div><span className="account-role"><ShieldAlert size={15} /> MFA protected</span></header>
    {message && <div className="form-message" role="status">{message}</div>}
    <section className="dashboard-card">
      <div className="card-heading"><LifeBuoy /><div><h2>Complaint queue</h2><p>Received: {data?.counts.submitted ?? 0} · Being reviewed: {data?.counts.under_review ?? 0} · Resolved: {data?.counts.resolved ?? 0} · Closed: {data?.counts.dismissed ?? 0}</p></div><button type="button" className="button button-secondary" disabled={!!busy} onClick={() => void load()}><RefreshCw size={15} /> Refresh</button></div>
      <label className="field-label" htmlFor="complaint-status-filter">Show</label>
      <select id="complaint-status-filter" className="form-input" value={status} onChange={event => { setStatus(event.target.value); setPage(1); }} style={{ maxWidth: 260, marginBottom: 14 }}><option value="open">Waiting (received or being reviewed)</option><option value="submitted">Received</option><option value="under_review">Being reviewed</option><option value="resolved">Resolved</option><option value="dismissed">Closed</option><option value="all">All complaints</option></select>
      {!data ? <div className="loading-card">Complaint data is unavailable.</div> : data.items.length === 0 ? <div className="loading-card">No complaints match this filter.</div> : <div className="advertise-status-list">{data.items.map(item => {
        const open = item.status === "submitted" || item.status === "under_review";
        return <article className="advertise-review-item" key={item.id} style={{ flexWrap: "wrap" }}><div style={{ minWidth: 0, flex: "1 1 320px" }}>
          <b>{item.categoryLabel}</b> <span className="account-role">{item.status.replaceAll("_", " ")}</span>
          <p style={{ overflowWrap: "anywhere" }}>{item.description}</p>
          {item.paymentReference && <small style={{ display: "block", overflowWrap: "anywhere" }}>Payment evidence reference: <b>{item.paymentReference}</b></small>}
          {item.subject && <small style={{ display: "block", overflowWrap: "anywhere" }}>About: {item.subject}</small>}
          <small style={{ display: "block", overflowWrap: "anywhere" }}>From: {item.reporter ? <>{item.reporter.name} · {item.reporter.phone || item.reporter.email || "no contact"} · {item.reporter.role} · <Link href={`/super-admin/accounts?account=${item.reporter.id}`}>trace account</Link></> : "account no longer exists"}</small>
          {item.targetAccount && <small style={{ display: "block", overflowWrap: "anywhere" }}>Linked account: {item.targetAccount.name} · <Link href={`/super-admin/accounts?account=${item.targetAccount.id}`}>trace account</Link></small>}
          {item.campaign && <small style={{ display: "block", overflowWrap: "anywhere" }}>Promotion: {item.campaign.name} · {item.campaign.status} · billing {item.campaign.billingStatus}{item.campaign.price != null ? ` · GHS ${item.campaign.price.toFixed(2)}` : ""}{item.campaign.paymentReference ? ` · started payment ${item.campaign.paymentReference}` : " · no payment started"} · <Link href="/super-admin/advertising">open advertising control centre</Link></small>}
          <small style={{ display: "block" }}>Sent {date(item.createdAt)}</small>
          {Boolean(item.evidenceCount) && <small style={{ display: "block" }}>Evidence photos: {Array.from({ length: item.evidenceCount || 0 }, (_, index) => <a key={index} className="text-link" style={{ marginRight: 10 }} href={`/api/super-admin/complaints/${item.id}/evidence/${index}`} target="_blank" rel="noopener noreferrer">Open photo {index + 1}</a>)}</small>}
          {item.resolutionNote && <small style={{ display: "block", overflowWrap: "anywhere" }}>Last reply: {item.resolutionNote}</small>}
        </div>
        {open && <div style={{ display: "grid", gap: 8, flex: "1 1 280px", minWidth: 0 }}>
          <label className="field-label" htmlFor={`note-${item.id}`}>Reply to the user (minimum 10 characters)</label>
          <textarea id={`note-${item.id}`} className="form-input" rows={2} maxLength={1000} value={notes[item.id] || ""} onChange={event => setNotes(current => ({ ...current, [item.id]: event.target.value }))} />
          <label className="field-label" htmlFor={`link-${item.id}`}>Record ID of the account this is about (optional)</label>
          <input id={`link-${item.id}`} className="form-input" maxLength={24} value={links[item.id] || ""} onChange={event => setLinks(current => ({ ...current, [item.id]: event.target.value }))} placeholder="From the account directory" />
          <div className="advertise-review-actions">
            {item.status === "submitted" && <button type="button" className="button button-soft" disabled={!!busy} onClick={() => void decide(item, "under_review")}>Start review</button>}
            <button type="button" className="button button-primary" disabled={!!busy} onClick={() => void decide(item, "resolved")}>Resolve</button>
            <button type="button" className="button button-soft" disabled={!!busy} onClick={() => void decide(item, "dismissed")}>Close without action</button>
          </div>
        </div>}
        </article>;
      })}</div>}
      {data && <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 12, marginTop: 16 }}><small>{data.pagination.total} complaints · page {data.pagination.page} of {data.pagination.totalPages}</small><div className="advertise-review-actions"><button type="button" className="button button-secondary" disabled={!!busy || page <= 1} onClick={() => setPage(value => Math.max(1, value - 1))}>Previous</button><button type="button" className="button button-secondary" disabled={!!busy || page >= data.pagination.totalPages} onClick={() => setPage(value => value + 1)}>Next</button></div></div>}
    </section>
  </div></main>;
}
