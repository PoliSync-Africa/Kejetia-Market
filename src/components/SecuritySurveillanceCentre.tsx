"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { Activity, AlertOctagon, AlertTriangle, CheckCircle2, LockKeyhole, RefreshCw, ShieldAlert, ShieldCheck } from "lucide-react";

type SecurityEvent = {
  id: string; type: string; severity: string; route: string; method: string; httpStatus: number | null;
  networkRef: string; actorRef: string; details: Record<string, string | number | boolean | null>; createdAt: string | null;
};
type Payload = {
  generatedAt: string; windowDays: number; totalEvents: number; returnedEvents: number; truncated: boolean;
  pagination: { page: number; pageSize: number; totalMatchingEvents: number; totalPages: number };
  filters: { type: string | null; severity: string | null; search: string | null };
  summary: { criticalEvents: number; highEvents: number; rateLimitedEvents: number; failedLoginEvents: number; lockedAccountEvents: number; privilegedActions: number };
  bySeverity: { critical: number; high: number; medium: number; info: number };
  events: SecurityEvent[];
  privilegedActions: { action: string; targetType: string; actorType: string; createdAt: string | null }[];
  collectionStatus: string; safeguards: string[];
};

export default function SecuritySurveillanceCentre() {
  const [data, setData] = useState<Payload | null>(null);
  const [message, setMessage] = useState("Loading security telemetry…");
  const [busy, setBusy] = useState(false);
  const [severity, setSeverity] = useState("all");
  const [eventType, setEventType] = useState("all");
  const [query, setQuery] = useState("");
  const [page, setPage] = useState(1);
  const [refreshNonce, setRefreshNonce] = useState(0);
  const [debouncedQuery, setDebouncedQuery] = useState("");
  const [hasLoaded, setHasLoaded] = useState(false);
  const requestSequence = useRef(0);
  const latestRequestController = useRef<AbortController | null>(null);

  // Delay search traffic while typing; filter/page changes still reload promptly.
  useEffect(() => {
    const timer = window.setTimeout(() => setDebouncedQuery(query.trim().slice(0, 80)), 300);
    return () => window.clearTimeout(timer);
  }, [query]);

  const load = useCallback(async (signal: AbortSignal, requestId: number) => {
    const params = new URLSearchParams({ page: String(page), pageSize: "100" });
    if (severity !== "all") params.set("severity", severity);
    if (eventType !== "all") params.set("type", eventType);
    if (debouncedQuery) params.set("search", debouncedQuery);
    try {
      const response = await fetch("/api/super-admin/security-surveillance?" + params.toString(), {
        cache: "no-store", headers: { Accept: "application/json" }, signal
      });
      const payload = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(payload.error || "Could not load security telemetry. Recent Super Admin MFA may be required.");
      if (signal.aborted || requestId !== requestSequence.current) return;
      setData(payload as Payload);
      setHasLoaded(true);
      setMessage("");
    } catch (error) {
      if (signal.aborted || requestId !== requestSequence.current) return;
      // Keep the dashboard and filter controls mounted when refresh fails.
      setMessage(error instanceof Error ? error.message : "Could not load security telemetry.");
    } finally {
      if (!signal.aborted && requestId === requestSequence.current) setBusy(false);
    }
  }, [page, severity, eventType, debouncedQuery]);

  useEffect(() => {
    const controller = new AbortController();
    latestRequestController.current?.abort();
    latestRequestController.current = controller;
    const requestId = ++requestSequence.current;
    setBusy(true);
    void load(controller.signal, requestId);
    return () => {
      controller.abort();
      if (latestRequestController.current === controller) latestRequestController.current = null;
    };
  }, [load, refreshNonce]);

  const number = (value: number) => new Intl.NumberFormat("en-GH").format(value);
  const date = (value: string | null) => value ? new Date(value).toLocaleString("en-GB", { dateStyle: "medium", timeStyle: "short" }) : "—";
  const visible = data?.events || [];
  const totalPages = data?.pagination.totalPages ?? 0;
  const sevStyle = (value: string) => ({
    borderRadius: 999, padding: "5px 8px", fontSize: 11, fontWeight: 800 as const, textTransform: "uppercase" as const,
    color: value === "critical" ? "#991b1b" : value === "high" ? "#9a3412" : value === "medium" ? "#92400e" : "#166534",
    background: value === "critical" ? "#fee2e2" : value === "high" ? "#ffedd5" : value === "medium" ? "#fef3c7" : "#dcfce7"
  });

  return <div style={{ paddingTop: 16, paddingBottom: 48 }}>
    <header style={{ background: "linear-gradient(125deg,#111827 0%,#172554 55%,#164e63 100%)", borderRadius: 22, padding: "clamp(22px,4vw,36px)", color: "#fff", marginBottom: 22, boxShadow: "0 16px 40px rgba(0,0,0,.12)" }}>
      <div style={{ display: "flex", alignItems: "center", gap: 10, marginBottom: 12, color: "#bae6fd", fontSize: 12, fontWeight: 800, letterSpacing: ".12em" }}><ShieldAlert size={17} /> SUPER ADMIN / CYBERSECURITY</div>
      <h1 style={{ fontSize: "clamp(27px,4vw,38px)", lineHeight: 1.1, margin: "0 0 12px" }}>Anti-Hacker Security Surveillance</h1>
      <p style={{ maxWidth: 780, lineHeight: 1.7, margin: "0 0 18px", color: "#dbeafe" }}>Monitor authentication failures, access throttling and privileged activity. Review evidence and respond deliberately; this is defensive platform telemetry, not covert personal surveillance.</p>
      <div style={{ display: "flex", gap: 12, flexWrap: "wrap", alignItems: "center" }}>
        <span style={{ display: "inline-flex", alignItems: "center", gap: 7, border: "1px solid #ffffff38", borderRadius: 999, padding: "7px 11px", fontSize: 12 }}><LockKeyhole size={14} /> Super Admin · recent MFA required for telemetry</span>
        <button type="button" onClick={() => setRefreshNonce(value => value + 1)} disabled={busy} style={{ display: "inline-flex", alignItems: "center", gap: 8, border: 0, borderRadius: 10, padding: "10px 14px", background: "#fff", color: "#172033", fontWeight: 750, cursor: busy ? "wait" : "pointer", opacity: busy ? .7 : 1 }}><RefreshCw size={15} /> {busy ? "Refreshing…" : "Refresh telemetry"}</button>
      </div>
    </header>

    {message && <div className="form-message" role="status" style={{ marginBottom: 18 }}>{message}</div>}
    {(data || !hasLoaded) && <>
      <section className="admin-dashboard-security-note" style={{ marginBottom: 20 }}>
        <span className="admin-dashboard-security-icon"><ShieldCheck size={19} /></span>
        <div><strong>{data?.collectionStatus || (busy ? "Loading security telemetry…" : "Security telemetry unavailable")}</strong><p>{data ? <>Last refreshed {date(data.generatedAt)}. Window: {data.windowDays} days. Network and account identifiers are masked fingerprints, not raw addresses or emails.</> : "Existing results are retained when a refresh fails. Retry after checking access and recent MFA."}</p></div>
      </section>
      {data?.truncated && <div className="form-message" role="status" style={{ marginBottom: 18 }}>More matching events are available on later pages. Use the server-side filters to narrow the investigation.</div>}
      {data && <section className="metric-grid" aria-label="Security event summary" style={{ marginBottom: 22 }}>
        <div className="metric-card"><AlertOctagon /><span>Critical events</span><strong>{number(data.summary.criticalEvents)}</strong><small>High-priority review</small></div>
        <div className="metric-card"><AlertTriangle /><span>High-severity events</span><strong>{number(data.summary.highEvents)}</strong><small>Possible abuse patterns</small></div>
        <div className="metric-card"><LockKeyhole /><span>Failed sign-ins</span><strong>{number(data.summary.failedLoginEvents)}</strong><small>Recorded in the last 30 days</small></div>
        <div className="metric-card"><Activity /><span>Rate-limit events</span><strong>{number(data.summary.rateLimitedEvents)}</strong><small>Authentication throttling</small></div>
        <div className="metric-card"><LockKeyhole /><span>Lockout incidents</span><strong>{number(data.summary.lockedAccountEvents)}</strong><small>Deduplicated incident records</small></div>
      </section>}

      <section style={{ background: "var(--card, #fff)", border: "1px solid var(--border, #e5e7eb)", borderRadius: 16, padding: 18, marginBottom: 20 }}>
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 12, flexWrap: "wrap", marginBottom: 14 }}>
          <div><h2 style={{ margin: 0, fontSize: 21 }}>Security event stream</h2><p style={{ margin: "6px 0 0", color: "var(--muted, #6b7280)", fontSize: 13 }}>{data ? <>Showing {number(data.returnedEvents)} of {number(data.pagination.totalMatchingEvents)} matching events · page {number(data.pagination.page)} of {number(data.pagination.totalPages)}.</> : "Event results appear here when telemetry loads."}</p></div>
          <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
            <select aria-label="Event type filter" value={eventType} onChange={event => { setEventType(event.target.value); setPage(1); }} style={{ border: "1px solid #d1d5db", borderRadius: 9, padding: "9px 10px", background: "white", color: "#111827" }}>
              <option value="all">All event types</option><option value="auth.login_failed">Login failed</option><option value="auth.account_locked">Account locked</option><option value="auth.rate_limited">Rate limited</option><option value="auth.login_success">Login success</option><option value="super_admin.login_failed">Super Admin login failed</option><option value="super_admin.mfa_failed">Super Admin MFA failed</option><option value="super_admin.account_locked">Super Admin locked</option><option value="super_admin.rate_limited">Super Admin rate limited</option>
            </select>
            <select aria-label="Severity filter" value={severity} onChange={event => { setSeverity(event.target.value); setPage(1); }} style={{ border: "1px solid #d1d5db", borderRadius: 9, padding: "9px 10px", background: "white", color: "#111827" }}>
              <option value="all">All severities</option><option value="critical">Critical</option><option value="high">High</option><option value="medium">Medium</option><option value="info">Info</option>
            </select>
            <input aria-label="Search security events" value={query} onChange={event => { setQuery(event.target.value.slice(0, 80)); setPage(1); }} placeholder="Search type, route, reference" style={{ border: "1px solid #d1d5db", borderRadius: 9, padding: "9px 10px", minWidth: 230, maxWidth: "100%" }} />
          </div>
        </div>
        {!data || visible.length === 0 ? <div style={{ padding: "26px 8px", textAlign: "center", color: "var(--muted, #6b7280)" }}><CheckCircle2 size={24} style={{ margin: "0 auto 8px" }} /><p style={{ margin: 0 }}>{data ? (data.totalEvents ? "No events match these filters." : "No events have been recorded in this period yet. New authentication activity will appear as it occurs.") : (busy ? "Loading security events…" : "No current results are available. Use Refresh telemetry to retry.")}</p></div> :
          <div style={{ overflowX: "auto" }}><table style={{ width: "100%", borderCollapse: "collapse", minWidth: 850, fontSize: 13 }}>
            <thead><tr style={{ textAlign: "left", borderBottom: "1px solid #e5e7eb" }}>{["Severity", "Event", "Endpoint", "HTTP", "Network ref", "Account ref", "Evidence", "Time"].map(label => <th key={label} style={{ padding: "11px 10px", whiteSpace: "nowrap" }}>{label}</th>)}</tr></thead>
            <tbody>{visible.map(event => <tr key={event.id} style={{ borderBottom: "1px solid #f0f0f0", verticalAlign: "top" }}>
              <td style={{ padding: "13px 10px" }}><span style={sevStyle(event.severity)}>{event.severity}</span></td>
              <td style={{ padding: "13px 10px", fontWeight: 700 }}>{event.type}</td>
              <td style={{ padding: "13px 10px", whiteSpace: "nowrap" }}>{event.method} {event.route}</td>
              <td style={{ padding: "13px 10px" }}>{event.httpStatus ?? "—"}</td>
              <td style={{ padding: "13px 10px", fontFamily: "monospace" }}>{event.networkRef}</td>
              <td style={{ padding: "13px 10px", fontFamily: "monospace" }}>{event.actorRef}</td>
              <td style={{ padding: "13px 10px", minWidth: 180 }}>{Object.keys(event.details).length ? Object.entries(event.details).map(([key,value]) => <div key={key}><strong>{key}:</strong> {String(value)}</div>) : "—"}</td>
              <td style={{ padding: "13px 10px", whiteSpace: "nowrap" }}>{date(event.createdAt)}</td>
            </tr>)}</tbody>
          </table></div>}
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 12, flexWrap: "wrap", marginTop: 14 }}>
          <span style={{ color: "var(--muted, #6b7280)", fontSize: 13 }}>{data ? `Server-side filtered results · ${number(data.pagination.totalMatchingEvents)} matches` : "Pagination is unavailable until results load."}</span>
          <div style={{ display: "flex", gap: 8 }}>
            <button type="button" className="button button-soft" disabled={busy || !data || page <= 1} onClick={() => setPage(value => Math.max(1, value - 1))}>Previous page</button>
            <button type="button" className="button button-soft" disabled={busy || !data || page >= totalPages} onClick={() => setPage(value => Math.min(totalPages, value + 1))}>Next page</button>
          </div>
        </div>
      </section>

      {data && <section style={{ background: "var(--card, #fff)", border: "1px solid var(--border, #e5e7eb)", borderRadius: 16, padding: 18, marginBottom: 20 }}>
        <h2 style={{ margin: "0 0 6px", fontSize: 21 }}>Recent privileged activity</h2>
        <p style={{ margin: "0 0 14px", color: "var(--muted, #6b7280)", fontSize: 13 }}>Latest administrative audit records from the existing audit log.</p>
        {data.privilegedActions.length === 0 ? <p>No privileged audit actions found in this time window.</p> : <div style={{ overflowX: "auto" }}><table style={{ width: "100%", borderCollapse: "collapse", minWidth: 520, fontSize: 13 }}><thead><tr style={{ textAlign: "left", borderBottom: "1px solid #e5e7eb" }}><th style={{ padding: 10 }}>Action</th><th style={{ padding: 10 }}>Target</th><th style={{ padding: 10 }}>Actor type</th><th style={{ padding: 10 }}>Time</th></tr></thead><tbody>{data.privilegedActions.map((item,index)=><tr key={item.action+"-"+item.createdAt+"-"+index} style={{ borderBottom: "1px solid #f0f0f0" }}><td style={{ padding: 10 }}>{item.action}</td><td style={{ padding: 10 }}>{item.targetType}</td><td style={{ padding: 10 }}>{item.actorType}</td><td style={{ padding: 10, whiteSpace: "nowrap" }}>{date(item.createdAt)}</td></tr>)}</tbody></table></div>}
        <p style={{ marginTop: 12 }}><Link href="/admin/audit-logs" className="admin-dashboard-panel-link">Open full audit log</Link></p>
      </section>}

      {data && <section style={{ border: "1px solid #bfdbfe", background: "#eff6ff", color: "#1e3a8a", borderRadius: 14, padding: 18 }}>
        <h2 style={{ margin: "0 0 10px", fontSize: 17 }}>Privacy and response safeguards</h2>
        <ul style={{ margin: 0, paddingLeft: 20, lineHeight: 1.8 }}>{data.safeguards.map(item => <li key={item}>{item}</li>)}</ul>
      </section>}
    </>}
  </div>;
}
