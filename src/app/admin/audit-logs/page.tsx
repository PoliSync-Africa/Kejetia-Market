"use client";

import AdminWorkspaceBrand from "@/components/AdminWorkspaceBrand";
import Link from "next/link";
import { useEffect, useState, type FormEvent } from "react";
import { ArrowLeft, ChevronLeft, ChevronRight, Download, RefreshCw, Search, ShieldCheck } from "lucide-react";

type AuditEntry = { id: string; actorId: string; actorType: string; action: string; targetType: string; targetId: string; reason: string; previousStatus: string | null; nextStatus: string | null; permissions: string[]; createdAt: string | null };
type Payload = { items: AuditEntry[]; actions: string[]; pagination: { page: number; pageSize: number; totalItems: number; totalPages: number } };
type AuditFilters = { query: string; action: string; from: string; to: string; actorId: string; targetType: string };

const emptyFilters: AuditFilters = { query: "", action: "", from: "", to: "", actorId: "", targetType: "" };

export default function AdminAuditLogsPage() {
  const [data, setData] = useState<Payload | null>(null);
  const [message, setMessage] = useState("Loading audit records…");
  const [filters, setFilters] = useState<AuditFilters>(emptyFilters);
  const [appliedFilters, setAppliedFilters] = useState<AuditFilters>(emptyFilters);
  const [page, setPage] = useState(1);
  const [refreshKey, setRefreshKey] = useState(0);
  const [exportBusy, setExportBusy] = useState(false);
  const [exportMessage, setExportMessage] = useState("");

  useEffect(() => {
    let cancelled = false;
    const params = new URLSearchParams({ page: String(page), pageSize: "25" });
    if (appliedFilters.query.trim()) params.set("q", appliedFilters.query.trim());
    if (appliedFilters.action) params.set("action", appliedFilters.action);
    if (appliedFilters.from) params.set("from", appliedFilters.from);
    if (appliedFilters.to) params.set("to", appliedFilters.to);
    if (appliedFilters.actorId.trim()) params.set("actorId", appliedFilters.actorId.trim());
    if (appliedFilters.targetType.trim()) params.set("targetType", appliedFilters.targetType.trim());
    setMessage("Loading audit records…");
    fetch("/api/admin/audit-logs?" + params.toString(), { cache: "no-store" })
      .then(async response => {
        const payload = await response.json();
        if (!response.ok) throw new Error(payload.error || "Unable to load audit records.");
        if (!cancelled) { setData(payload); setMessage(""); }
      })
      .catch(error => {
        if (!cancelled) { setData(null); setMessage(error instanceof Error ? error.message : "Unable to load audit records."); }
      });
    return () => { cancelled = true; };
  }, [appliedFilters, page, refreshKey]);

  const totalPages = data?.pagination.totalPages ?? 0;
  const firstRecord = data && data.pagination.totalItems > 0 ? (data.pagination.page - 1) * data.pagination.pageSize + 1 : 0;
  const lastRecord = data ? Math.min(data.pagination.page * data.pagination.pageSize, data.pagination.totalItems) : 0;

  function applyFilters(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setPage(1);
    setAppliedFilters({ ...filters });
  }

  async function exportAuditCsv() {
    setExportBusy(true);
    setExportMessage("");
    const params = new URLSearchParams({ format: "csv" });
    if (appliedFilters.query.trim()) params.set("q", appliedFilters.query.trim());
    if (appliedFilters.action) params.set("action", appliedFilters.action);
    if (appliedFilters.from) params.set("from", appliedFilters.from);
    if (appliedFilters.to) params.set("to", appliedFilters.to);
    if (appliedFilters.actorId.trim()) params.set("actorId", appliedFilters.actorId.trim());
    if (appliedFilters.targetType.trim()) params.set("targetType", appliedFilters.targetType.trim());
    try {
      const response = await fetch("/api/admin/audit-logs?" + params.toString(), { cache: "no-store" });
      if (!response.ok) {
        const payload = await response.json().catch(() => ({}));
        throw new Error(payload.error || "Unable to export audit records.");
      }
      const blob = await response.blob();
      const objectUrl = URL.createObjectURL(blob);
      const link = document.createElement("a");
      link.href = objectUrl;
      link.download = "kejetia-audit-log.csv";
      document.body.appendChild(link);
      link.click();
      link.remove();
      URL.revokeObjectURL(objectUrl);
      setExportMessage("Filtered audit CSV downloaded.");
    } catch (error) {
      setExportMessage(error instanceof Error ? error.message : "Unable to export audit records.");
    } finally {
      setExportBusy(false);
    }
  }

  return <main className="app-page"><div className="app-shell">
    <AdminWorkspaceBrand /><Link href="/super-admin" className="back-link"><ArrowLeft size={16} /> Super Admin dashboard</Link>
    <div className="page-title"><div><span className="section-kicker">SUPER ADMIN / SECURITY</span><h1>Audit & security</h1><p>Search recorded privileged actions and moderation decisions. Sensitive values are intentionally excluded from exports.</p></div><span className="account-role"><ShieldCheck size={15} /> Recent MFA required</span></div>
    <form className="dashboard-card" style={{ marginBottom: 18 }} onSubmit={applyFilters}>
      <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit,minmax(min(100%,220px),1fr))", gap: 12, alignItems: "end" }}>
        <label style={{ display: "grid", gap: 5 }}><span><Search size={15} style={{ display: "inline", verticalAlign: "text-bottom", marginRight: 5 }} />Search</span><input aria-label="Search audit log" name="audit-search" value={filters.query} onChange={e => setFilters(current => ({ ...current, query: e.target.value }))} placeholder="Action, target or reason" maxLength={100} /></label>
        <label style={{ display: "grid", gap: 5 }}><span>Action</span><select aria-label="Filter audit action" name="audit-action" value={filters.action} onChange={e => setFilters(current => ({ ...current, action: e.target.value }))}><option value="">All actions</option>{(data?.actions || []).map(value => <option key={value} value={value}>{value.replaceAll("_", " ")}</option>)}</select></label>
        <label style={{ display: "grid", gap: 5 }}><span>From date</span><input aria-label="Audit start date" name="audit-from" type="date" value={filters.from} onChange={e => setFilters(current => ({ ...current, from: e.target.value }))} /></label>
        <label style={{ display: "grid", gap: 5 }}><span>To date</span><input aria-label="Audit end date" name="audit-to" type="date" value={filters.to} onChange={e => setFilters(current => ({ ...current, to: e.target.value }))} /></label>
        <label style={{ display: "grid", gap: 5 }}><span>Actor ID</span><input aria-label="Filter by actor ID" name="audit-actor-id" value={filters.actorId} onChange={e => setFilters(current => ({ ...current, actorId: e.target.value }))} maxLength={100} placeholder="Exact record ID" /></label>
        <label style={{ display: "grid", gap: 5 }}><span>Target type</span><input aria-label="Filter by target type" name="audit-target-type" value={filters.targetType} onChange={e => setFilters(current => ({ ...current, targetType: e.target.value }))} maxLength={80} placeholder="Exact target type" /></label>
        <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}><button type="submit">Apply filters</button><button type="button" onClick={() => { setFilters({ ...emptyFilters }); setAppliedFilters({ ...emptyFilters }); setPage(1); }} disabled={message === "Loading audit records…"}>Clear filters</button><button type="button" onClick={() => setRefreshKey(value => value + 1)} disabled={message === "Loading audit records…"}><RefreshCw size={15} /> Refresh</button></div>
      </div>
    </form>
    {message && <div className="form-message" role="status">{message}</div>}
    {exportMessage && <div className="form-message" role="status">{exportMessage}</div>}
    {data && <div className="metric-grid" style={{ marginBottom: 18 }}><div className="metric-card"><span>Matching records</span><strong>{data.pagination.totalItems}</strong></div><div className="metric-card"><span>Action types</span><strong>{data.actions.length}</strong></div><div className="metric-card"><span>Showing</span><strong>{firstRecord}–{lastRecord}</strong></div></div>}
    {data && <div className="dashboard-card" style={{ overflowX: "auto" }}>
      <div style={{ display: "flex", justifyContent: "space-between", gap: 12, alignItems: "center", flexWrap: "wrap", marginBottom: 12 }}><div><h2>Audit records</h2><p>Exports include up to 5,000 matching records and omit free-text reasons and permission payloads.</p></div><button type="button" onClick={() => void exportAuditCsv()} disabled={exportBusy || message === "Loading audit records…"}><Download size={15} /> {exportBusy ? "Exporting…" : "Export filtered CSV"}</button></div>
      <table style={{ width: "100%", borderCollapse: "collapse", minWidth: 900 }}><thead><tr>{["Timestamp", "Actor", "Action", "Target", "Change / reason"].map(label => <th scope="col" key={label} style={{ textAlign: "left", padding: 10 }}>{label}</th>)}</tr></thead><tbody>{data.items.map(entry => <tr key={entry.id} style={{ borderTop: "1px solid var(--border,#ddd)" }}><td style={{ padding: 10, whiteSpace: "nowrap" }}>{entry.createdAt ? new Date(entry.createdAt).toLocaleString() : "—"}</td><td style={{ padding: 10 }}><code>{entry.actorId.slice(-10)}</code><small style={{ display: "block" }}>{entry.actorType}</small></td><td style={{ padding: 10 }}>{entry.action.replaceAll("_", " ")}</td><td style={{ padding: 10 }}>{entry.targetType} <code>{entry.targetId.slice(-10)}</code></td><td style={{ padding: 10 }}>{entry.reason || ([entry.previousStatus, entry.nextStatus].filter(Boolean).join(" → ")) || entry.permissions.join(", ") || "—"}</td></tr>)}</tbody></table>
      {data.items.length === 0 && <p>No audit records match these filters. New records appear when audited administrative actions occur.</p>}
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 12, flexWrap: "wrap", paddingTop: 16 }}><span aria-live="polite">Page {data.pagination.page} of {Math.max(totalPages, 1)}</span><div style={{ display: "flex", gap: 8 }}><button type="button" onClick={() => setPage(value => Math.max(1, value - 1))} disabled={page <= 1 || message === "Loading audit records…"}><ChevronLeft size={16} /> Previous</button><button type="button" onClick={() => setPage(value => Math.min(totalPages, value + 1))} disabled={page >= totalPages || message === "Loading audit records…"}>Next <ChevronRight size={16} /></button></div></div>
    </div>}
  </div></main>;
}
