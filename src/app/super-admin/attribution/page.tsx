"use client";

import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { ArrowLeft, RefreshCw, Search, Users, ChartNoAxesColumn } from "lucide-react";

type SourceCount = { source: string; count: number };
type AttributionRecord = { accountId: string; source: string; sourceDetail: string; registeredAt: string | null; approvalStatus: string };
type Report = {
  metrics: { totalRegistrations: number; attributionCoverage: number; missingAttribution: number };
  sourceCounts: SourceCount[];
  records: AttributionRecord[];
  recordLimit: number;
};

const SOURCE_LABELS: Record<string, string> = {
  facebook: "Facebook", tiktok: "TikTok", instagram: "Instagram", google: "Google / search",
  friend: "Friend or family", whatsapp: "WhatsApp", advertisement: "Online advertisement",
  radio: "Radio", television: "Television", influencer: "Influencer / creator",
  event: "Event / community outreach", other: "Other", not_recorded: "Not recorded"
};

export default function SuperAdminAttributionPage() {
  const [report, setReport] = useState<Report | null>(null);
  const [from, setFrom] = useState("");
  const [to, setTo] = useState("");
  const [query, setQuery] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  const load = useCallback(async () => {
    setBusy(true);
    setError("");
    try {
      const params = new URLSearchParams();
      if (from) params.set("from", from);
      if (to) params.set("to", to);
      const response = await fetch("/api/super-admin/attribution" + (params.size ? "?" + params.toString() : ""), {
        credentials: "same-origin", cache: "no-store"
      });
      const data = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(data.error || "Could not load attribution records.");
      setReport(data as Report);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not load attribution records.");
    } finally {
      setBusy(false);
    }
  }, [from, to]);

  useEffect(() => { void load(); }, [load]);

  const records = (report?.records || []).filter(record => {
    const value = (record.accountId + " " + (SOURCE_LABELS[record.source] || record.source) + " " + record.approvalStatus + " " + record.sourceDetail).toLowerCase();
    return value.includes(query.trim().toLowerCase());
  });

  return <main className="app-page admin-dashboard-orange"><div className="app-shell">
    <Link href="/super-admin" className="back-link"><ArrowLeft size={16} /> Super Admin Dashboard</Link>
    <header className="page-title"><div><span className="section-kicker">SUPER ADMIN / ANALYTICS</span><h1>Vendor registration attribution</h1><p>Review where vendor applicants heard about Kejetia Market and monitor attribution coverage.</p></div></header>
    {error && <p className="form-message" role="alert">{error}</p>}
    <section className="dashboard-metrics-grid" aria-label="Attribution summary">
      <article className="dashboard-metric-card"><Users size={20}/><span>Total vendor registrations</span><strong>{report?.metrics.totalRegistrations ?? "—"}</strong></article>
      <article className="dashboard-metric-card"><ChartNoAxesColumn size={20}/><span>Attribution coverage</span><strong>{report ? report.metrics.attributionCoverage + "%" : "—"}</strong></article>
      <article className="dashboard-metric-card"><Search size={20}/><span>Missing attribution</span><strong>{report?.metrics.missingAttribution ?? "—"}</strong></article>
    </section>
    <section className="seller-review-panel">
      <h2>Registration date range</h2>
      <div className="form-grid">
        <label className="field-label">From<input type="date" value={from} max={to || undefined} onChange={event => setFrom(event.target.value)} /></label>
        <label className="field-label">To<input type="date" value={to} min={from || undefined} onChange={event => setTo(event.target.value)} /></label>
      </div>
      <button type="button" className="button button-soft" onClick={() => void load()} disabled={busy}><RefreshCw size={15}/>{busy ? "Refreshing…" : "Refresh report"}</button>
    </section>
    <section className="seller-review-panel">
      <h2>Sources</h2>
      {report?.sourceCounts.length ? <div className="admin-table-wrap"><table className="admin-table"><thead><tr><th>Source</th><th>Registrations</th></tr></thead><tbody>{report.sourceCounts.map(item => <tr key={item.source}><td>{SOURCE_LABELS[item.source] || item.source}</td><td>{item.count}</td></tr>)}</tbody></table></div> : <p className="muted">No attribution totals for this date range.</p>}
    </section>
    <section className="seller-review-panel">
      <h2>Registration records</h2>
      <label className="field-label">Search account ID, source or status<input value={query} onChange={event => setQuery(event.target.value)} placeholder="Search records" /></label>
      <p className="muted">Showing up to {report?.recordLimit ?? 250} recent records. Contact details are intentionally excluded from this report.</p>
      {records.length ? <div className="admin-table-wrap"><table className="admin-table"><thead><tr><th>Account ID</th><th>Source</th><th>Registered</th><th>Approval status</th></tr></thead><tbody>{records.map(record => <tr key={record.accountId}><td><code>{record.accountId || "Unknown"}</code></td><td>{SOURCE_LABELS[record.source] || record.source}{record.sourceDetail ? " — " + record.sourceDetail : ""}</td><td>{record.registeredAt ? new Date(record.registeredAt).toLocaleString() : "Not recorded"}</td><td>{record.approvalStatus}</td></tr>)}</tbody></table></div> : <p className="muted">No records match your search.</p>}
    </section>
  </div></main>;
}
