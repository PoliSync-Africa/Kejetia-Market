"use client";

import Link from "next/link";
import { FormEvent, useCallback, useEffect, useState } from "react";
import { ArrowLeft, CalendarClock, CheckCircle2, RefreshCw, ShieldAlert, ShieldCheck, Wrench } from "lucide-react";
import AdminWorkspaceBrand from "@/components/AdminWorkspaceBrand";

type Mode = "off" | "on" | "scheduled";
type Maintenance = { mode: Mode; startAt: string | null; endAt: string | null; message: string; updatedAt: string | null };
function toInput(value: string | null) {
  return value ? new Date(value).toISOString().slice(0, 16) : "";
}
function fromUtcInput(value: string) {
  return new Date(`${value}:00Z`);
}
export default function SuperAdminMaintenancePage() {
  const [maintenance, setMaintenance] = useState<Maintenance | null>(null);
  const [mode, setMode] = useState<Mode>("off");
  const [startAt, setStartAt] = useState("");
  const [endAt, setEndAt] = useState("");
  const [message, setMessage] = useState("Kejetia Online Mall is undergoing scheduled maintenance. Please check back shortly.");
  const [reason, setReason] = useState("");
  const [notice, setNotice] = useState("Loading maintenance settings…");
  const [busy, setBusy] = useState(false);
  const load = useCallback(async () => {
    setNotice("Loading maintenance settings…");
    try {
      const response = await fetch("/api/super-admin/maintenance", { cache: "no-store" });
      const payload = await response.json();
      if (!response.ok) throw new Error(payload.error || "Unable to load maintenance settings.");
      const value = payload.maintenance as Maintenance;
      setMaintenance(value); setMode(value.mode); setStartAt(toInput(value.startAt)); setEndAt(toInput(value.endAt));
      setMessage(value.message || "Kejetia Online Mall is undergoing maintenance. Please check back shortly.");
      setNotice("");
    } catch (error) { setNotice(error instanceof Error ? error.message : "Unable to load maintenance settings."); }
  }, []);
  useEffect(() => { void load(); }, [load]);
  async function save(event: FormEvent) {
    event.preventDefault();
    if (reason.trim().length < 8) { setNotice("Enter a reason of at least 8 characters."); return; }
    if (maintenance && maintenance.mode !== mode && !window.confirm(`Confirm changing maintenance mode to ${mode.toUpperCase()}? This affects public marketplace access.`)) return;
    const proposedStartMs = startAt ? fromUtcInput(startAt).getTime() : NaN;
    const proposedEndMs = endAt ? fromUtcInput(endAt).getTime() : NaN;
    const nowMs = Date.now();
    const editingActiveSchedule =
      maintenance?.mode === "scheduled" &&
      !!maintenance.startAt &&
      !!maintenance.endAt &&
      new Date(maintenance.startAt).getTime() === proposedStartMs &&
      new Date(maintenance.startAt).getTime() <= nowMs &&
      new Date(maintenance.endAt).getTime() > nowMs;
    if (mode === "scheduled" && (
      !startAt ||
      !endAt ||
      !Number.isFinite(proposedStartMs) ||
      !Number.isFinite(proposedEndMs) ||
      (proposedStartMs <= nowMs && !editingActiveSchedule) ||
      proposedEndMs <= proposedStartMs ||
      (editingActiveSchedule && proposedEndMs <= nowMs)
    )) {
      setNotice("Choose a future start time, or keep the start of an active schedule unchanged; the end must be later than the start and remain in the future. Times are UTC."); return;
    }
    setBusy(true); setNotice("");
    try {
      const response = await fetch("/api/super-admin/maintenance", {
        method: "PATCH", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ mode, startAt: mode === "scheduled" ? fromUtcInput(startAt).toISOString() : null, endAt: mode === "scheduled" ? fromUtcInput(endAt).toISOString() : null, message, reason })
      });
      const payload = await response.json();
      if (!response.ok) throw new Error(payload.error || "Unable to update maintenance mode.");
      setReason(""); await load(); setNotice("Maintenance settings saved and recorded in the audit log.");
    } catch (error) { setNotice(error instanceof Error ? error.message : "Unable to update maintenance mode."); }
    finally { setBusy(false); }
  }
  const isActive = maintenance?.mode === "on" || (maintenance?.mode === "scheduled" && !!maintenance.startAt && !!maintenance.endAt && Date.now() >= new Date(maintenance.startAt).getTime() && Date.now() < new Date(maintenance.endAt).getTime());
  return <main className="app-page"><div className="app-shell"><AdminWorkspaceBrand/><Link href="/super-admin" className="back-link"><ArrowLeft size={16}/> Super Admin dashboard</Link>
    <div className="page-title"><div><span className="section-kicker">SUPER ADMIN / PLATFORM CONTROL</span><h1>Maintenance mode</h1><p>Temporarily restrict public marketplace access during planned work. Super Admin and administration routes remain accessible.</p></div><span className="account-role"><ShieldCheck size={15}/> Recent MFA required</span></div>
    <section className="dashboard-card" style={{ marginBottom: 18 }}>
      <div className="card-heading"><Wrench/><div><h2>Marketplace availability</h2><p>Changes take effect across public pages and API requests after a short cache window.</p></div></div>
      <div className="form-message" role={isActive ? "status" : "note"}>{maintenance ? (isActive ? "Maintenance is currently ACTIVE." : maintenance.mode === "scheduled" ? "Maintenance is scheduled and will activate automatically during the configured window." : "Maintenance is OFF. The public marketplace is available.") : "Loading current status…"}</div>
      {maintenance?.updatedAt && <p><small>Last updated: {new Date(maintenance.updatedAt).toLocaleString()} (your browser’s local time)</small></p>}
    </section>
    {notice && <div className="form-message" role="status">{notice}</div>}
    <section className="dashboard-card"><div className="card-heading"><CalendarClock/><div><h2>Configure maintenance</h2><p>Every change requires a reason and is written to the administrative audit log.</p></div></div>
      <form className="form-stack" onSubmit={save}>
        <label htmlFor="maintenance-mode">Mode</label>
        <select id="maintenance-mode" value={mode} onChange={event => setMode(event.target.value as Mode)} disabled={busy}>
          <option value="off">Off — marketplace available</option><option value="on">On now — activate immediately</option><option value="scheduled">Schedule — activate during a time window</option>
        </select>
        {mode === "scheduled" && <><label htmlFor="maintenance-start">Start date and time (UTC)</label><input id="maintenance-start" type="datetime-local" value={startAt} onChange={event => setStartAt(event.target.value)} required disabled={busy}/><label htmlFor="maintenance-end">End date and time (UTC)</label><input id="maintenance-end" type="datetime-local" value={endAt} onChange={event => setEndAt(event.target.value)} required disabled={busy}/><p><small>Times are interpreted as UTC. Scheduled windows must start in the future and last no longer than 7 days.</small></p></>}
        <label htmlFor="maintenance-message">Message shown to visitors</label><textarea id="maintenance-message" value={message} onChange={event => setMessage(event.target.value)} minLength={8} maxLength={500} required disabled={busy}/>
        <label htmlFor="maintenance-reason">Internal reason for the audit log</label><textarea id="maintenance-reason" value={reason} onChange={event => setReason(event.target.value)} minLength={8} maxLength={300} placeholder="Describe the reason for this maintenance change." required disabled={busy}/>
        <button type="submit" disabled={busy}>{busy ? "Saving…" : mode === "on" ? "Activate maintenance mode" : mode === "scheduled" ? "Save maintenance schedule" : "Turn maintenance off"}</button>
      </form>
    </section>
    <section className="dashboard-card" style={{ marginTop: 18 }}><div className="card-heading"><ShieldAlert/><div><h2>Access and safety</h2><p>Administration routes, the maintenance page, static assets and the health endpoint stay available. Public storefront pages and non-administration APIs return a maintenance response while active. Payment webhooks and scheduled jobs must remain narrowly allowlisted.</p></div></div></section>
  </div></main>;
}
