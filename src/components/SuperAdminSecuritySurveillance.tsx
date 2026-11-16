"use client";

import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { AlertOctagon, ArrowLeft, CheckCircle2, Clock3, RefreshCw, ShieldAlert, ShieldCheck, ShieldOff, Users } from "lucide-react";

type EventItem = {
  id: string; action: string; targetType: string; targetSuffix: string; reason: string;
  actorType: string; createdAt: string | null; severity: "high" | "medium" | "low";
  reviewStatus: "open" | "reviewed"; reviewNote: string; reviewedAt: string | null;
};
type SessionItem = { id: string; createdAt: string | null; lastSeenAt: string | null; expiresAt: string | null; mfaFresh: boolean };
type Payload = {
  events: EventItem[]; sessions: SessionItem[];
  counts: { totalAuditRecords: number; eventsReturned: number; openHigh: number; openMedium: number; activeSuperAdminSessions: number; mfaFreshSessions: number };
  limitations: string[];
};
const dateText = (value: string | null) => value ? new Date(value).toLocaleString() : "Not recorded";

export default function SuperAdminSecuritySurveillance() {
  const [data, setData] = useState<Payload | null>(null);
  const [message, setMessage] = useState("Loading security records…");
  const [busy, setBusy] = useState(false);
  const [filter, setFilter] = useState("all");

  const refresh = useCallback(async () => {
    setMessage("Loading security records…");
    try {
      const response = await fetch("/api/super-admin/security-surveillance", { cache: "no-store" });
      const payload = await response.json();
      if (!response.ok) throw new Error(payload.error || "Could not load security records.");
      setData(payload);
      setMessage("");
    } catch (error) {
      setData(null);
      setMessage(error instanceof Error ? error.message : "Could not load security records.");
    }
  }, []);

  useEffect(() => { void refresh(); }, [refresh]);

  async function act(body: Record<string, string>) {
    setBusy(true);
    setMessage("");
    try {
      const response = await fetch("/api/super-admin/security-surveillance", {
        method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body)
      });
      const payload = await response.json();
      if (!response.ok) throw new Error(payload.error || "Security action failed.");
      setMessage(payload.message || "Security action recorded.");
      if (body.action === "revoke_super_admin_sessions") {
        window.location.assign("/super-admin/login");
        return;
      }
      await refresh();
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "Security action failed.");
    } finally {
      setBusy(false);
    }
  }

  async function review(event: EventItem) {
    const note = window.prompt("Investigation note (required, max 300 characters):", "Reviewed; no further action at this time.");
    if (note === null) return;
    if (!note.trim()) { setMessage("An investigation note is required."); return; }
    await act({ action: "review_event", eventId: event.id, note: note.trim().slice(0, 300) });
  }

  async function revokeSessions() {
    const confirmed = window.confirm("Emergency action: revoke EVERY active Super Admin session, including your current session? You will need to sign in again.");
    if (!confirmed) return;
    const second = window.prompt("Type REVOKE to confirm emergency session revocation:");
    if (second !== "REVOKE") { setMessage("Session revocation cancelled; confirmation did not match."); return; }
    await act({ action: "revoke_super_admin_sessions", note: "REVOKE_ALL_SUPER_ADMIN_SESSIONS" });
  }

  const events = (data?.events ?? []).filter(event => filter === "all" || (filter === "open" && event.reviewStatus === "open") || event.severity === filter);
  return <main className="app-page admin-dashboard-orange"><div className="app-shell">
    <Link href="/super-admin" className="back-link"><ArrowLeft size={16} /> Super Admin dashboard</Link>
    <header className="admin-dashboard-hero super-admin-dashboard-hero">
      <div className="admin-dashboard-hero-content">
        <div className="admin-dashboard-hero-copy">
          <span className="admin-dashboard-eyebrow"><ShieldAlert size={15} /> SECURITY OPERATIONS</span>
          <h1>Security <span>Surveillance & Response</span></h1>
          <p>Monitor privileged audit activity, review suspicious administrative events, and contain compromised Super Admin sessions.</p>
          <div className="admin-dashboard-hero-meta"><span><ShieldCheck size={15} /> Recent MFA required</span><span><Clock3 size={15} /> Live database snapshot</span></div>
        </div>
        <div className="admin-dashboard-hero-actions">
          <button type="button" className="button button-secondary" disabled={busy} onClick={() => void refresh()}><RefreshCw size={15} /> Refresh</button>
          <button type="button" className="button button-danger" disabled={busy || !data?.counts.activeSuperAdminSessions} onClick={() => void revokeSessions()}><ShieldOff size={15} /> Revoke all Super Admin sessions</button>
        </div>
      </div>
    </header>

    {message && <p role="status" className="admin-dashboard-security-note">{message}</p>}
    {data && <>
      <section aria-label="Security metrics" className="metric-grid">
        <article className="metric-card"><span>High-risk open alerts</span><strong>{data.counts.openHigh}</strong><small>Heuristic classification</small></article>
        <article className="metric-card"><span>Medium-risk open alerts</span><strong>{data.counts.openMedium}</strong><small>Needs review</small></article>
        <article className="metric-card"><span>Active Super Admin sessions</span><strong>{data.counts.activeSuperAdminSessions}</strong><small>Emergency revoke available</small></article>
        <article className="metric-card"><span>Recent MFA sessions</span><strong>{data.counts.mfaFreshSessions}</strong><small>Verified within 10 minutes</small></article>
      </section>

      <section className="admin-dashboard-panel-card is-available" style={{ marginTop: 18 }}>
        <h2>Incident review queue</h2>
        <p className="admin-dashboard-panel-description">Recent privileged audit events. Severity is a rule-based triage aid, not proof of malicious activity.</p>
        <div style={{ display: "flex", gap: 8, flexWrap: "wrap", margin: "14px 0" }}>
          {["all", "open", "high", "medium", "low"].map(value => <button type="button" key={value} className={filter === value ? "button button-primary" : "button button-secondary"} onClick={() => setFilter(value)}>{value === "all" ? "All events" : value === "open" ? "Open reviews" : value[0].toUpperCase() + value.slice(1)}</button>)}
        </div>
        {events.length === 0 ? <p>No events match this filter.</p> : <div style={{ display: "grid", gap: 12 }}>
          {events.map(event => <article key={event.id} style={{ border: "1px solid var(--border, #dedede)", borderRadius: 12, padding: 16 }}>
            <div style={{ display: "flex", gap: 10, justifyContent: "space-between", flexWrap: "wrap" }}>
              <strong>{event.action}</strong>
              <span style={{ fontWeight: 700, color: event.severity === "high" ? "#b91c1c" : event.severity === "medium" ? "#a16207" : "inherit" }}>{event.severity.toUpperCase()} RISK · {event.reviewStatus.toUpperCase()}</span>
            </div>
            <p style={{ margin: "8px 0" }}>{event.reason || "No reason recorded."}</p>
            <small>Target: {event.targetType}{event.targetSuffix ? " · ID ending " + event.targetSuffix : ""} · Actor: {event.actorType} · {dateText(event.createdAt)}</small>
            {event.reviewStatus === "reviewed" ? <p><CheckCircle2 size={14} style={{ display: "inline" }} /> Review note: {event.reviewNote} · {dateText(event.reviewedAt)}</p> : <div style={{ marginTop: 12 }}><button type="button" className="button button-secondary" disabled={busy} onClick={() => void review(event)}><CheckCircle2 size={15} /> Record investigation review</button></div>}
          </article>)}
        </div>}
      </section>

      <section className="admin-dashboard-panel-card is-available" style={{ marginTop: 18 }}>
        <h2><Users size={19} style={{ display: "inline" }} /> Active Super Admin sessions</h2>
        <p className="admin-dashboard-panel-description">Session tokens are never shown. Revocation invalidates every primary Super Admin session, including the current one.</p>
        {data.sessions.length === 0 ? <p>No unexpired sessions found.</p> : <div style={{ overflowX: "auto" }}><table style={{ width: "100%", borderCollapse: "collapse" }}><thead><tr><th align="left">Session suffix</th><th align="left">Created</th><th align="left">Last activity</th><th align="left">Expires</th><th align="left">MFA freshness</th></tr></thead><tbody>{data.sessions.map(session => <tr key={session.id}><td>{session.id || "—"}</td><td>{dateText(session.createdAt)}</td><td>{dateText(session.lastSeenAt)}</td><td>{dateText(session.expiresAt)}</td><td>{session.mfaFresh ? "Recent" : "Not recent"}</td></tr>)}</tbody></table></div>}
      </section>
      <section className="admin-dashboard-security-note" style={{ marginTop: 18 }}>
        <AlertOctagon size={20} />
        <div><strong>Coverage and operational limits</strong><ul>{data.limitations.map(item => <li key={item}>{item}</li>)}</ul></div>
      </section>
    </>}
  </div></main>;
}
