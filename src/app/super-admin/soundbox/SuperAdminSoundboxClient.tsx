"use client";

import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { Activity, AlertTriangle, ArrowLeft, CheckCircle2, Clock3, MonitorSmartphone, RefreshCw, ShieldCheck, Volume2, XCircle } from "lucide-react";

type EventRow = { _id?: string; id?: string; eventType: string; result: "passed" | "warning" | "failed"; route: string; durationMs?: number; viewport?: { width: number; height: number }; details: string[]; createdAt: string };
type Payload = { environment?: string; timestamp?: string; checks?: { database?: string }; events?: EventRow[]; error?: string };

function tone(kind: "success" | "warning" | "critical") {
  try {
    const context = new window.AudioContext();
    const frequencies = kind === "critical" ? [440, 220] : kind === "warning" ? [440, 330] : [660, 880];
    frequencies.forEach((frequency, index) => {
      const oscillator = context.createOscillator();
      const gain = context.createGain();
      oscillator.frequency.value = frequency;
      gain.gain.setValueAtTime(0.0001, context.currentTime + index * 0.16);
      gain.gain.exponentialRampToValueAtTime(0.1, context.currentTime + index * 0.16 + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.0001, context.currentTime + index * 0.16 + 0.13);
      oscillator.connect(gain); gain.connect(context.destination);
      oscillator.start(context.currentTime + index * 0.16); oscillator.stop(context.currentTime + index * 0.16 + 0.14);
    });
    window.setTimeout(() => { void context.close(); }, 800);
  } catch { /* Browser audio is optional. */ }
}

function dateLabel(value?: string) {
  if (!value) return "Not available";
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? "Not available" : date.toLocaleString();
}

export default function SuperAdminSoundboxClient() {
  const [data, setData] = useState<Payload | null>(null);
  const [loading, setLoading] = useState(true);
  const [running, setRunning] = useState(false);
  const [message, setMessage] = useState("Loading staging diagnostics…");
  const [error, setError] = useState("");

  const refresh = useCallback(async () => {
    setLoading(true); setError("");
    try {
      const response = await fetch("/api/super-admin/soundbox", { cache: "no-store" });
      const body = await response.json() as Payload;
      if (!response.ok) { setData(null); setError(body.error || "Unable to load history."); setMessage(response.status === 403 ? "Recent MFA is required. Complete step-up verification and reload." : "Soundbox is unavailable in this environment."); return; }
      setData(body); setMessage(body.checks?.database === "reachable" ? "Staging database reachable. Browser checks reflect this session only." : "Staging database check failed.");
    } catch { setData(null); setError("The Soundbox API could not be reached."); setMessage("Diagnostics endpoint unavailable."); }
    finally { setLoading(false); }
  }, []);

  useEffect(() => { void refresh(); }, [refresh]);

  const run = useCallback(async () => {
    setRunning(true); setError("");
    const started = performance.now();
    let healthy = false;
    const details: string[] = [];
    try {
      const response = await fetch("/api/health", { cache: "no-store" });
      const body = await response.json() as { status?: string; checks?: { database?: string } };
      healthy = response.ok && body.status === "ok" && body.checks?.database === "reachable";
      details.push(healthy ? "Public health endpoint passed; database is reachable." : "Public health endpoint returned a degraded status or unsuccessful HTTP response.");
    } catch { details.push("Public health endpoint request failed."); }
    const nav = performance.getEntriesByType("navigation")[0] as PerformanceNavigationTiming | undefined;
    if (nav && nav.domContentLoadedEventEnd > 0) details.push("Current page DOM content loaded in approximately " + Math.round(nav.domContentLoadedEventEnd) + " ms.");
    else details.push("Browser navigation timing unavailable.");
    details.push("Viewport: " + window.innerWidth + " × " + window.innerHeight + " pixels.");
    details.push("This does not represent a complete buyer, seller, advertising, checkout, or payment journey.");
    const durationMs = Math.round(performance.now() - started);
    const result: EventRow["result"] = !healthy ? "failed" : durationMs > 3000 ? "warning" : "passed";
    try {
      const response = await fetch("/api/super-admin/soundbox", { method: "POST", cache: "no-store", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ eventType: "health-check", result, route: window.location.pathname, durationMs, viewport: { width: window.innerWidth, height: window.innerHeight }, details }) });
      const saved = await response.json() as { error?: string };
      if (!response.ok) throw new Error(saved.error || "Unable to save diagnostic event.");
      setMessage(result === "failed" ? "Failure recorded." : result === "warning" ? "Completed with a performance warning." : "Diagnostic passed; review evidence and limitations.");
      tone(result === "failed" ? "critical" : result === "warning" ? "warning" : "success");
      await refresh();
    } catch (cause) { setError(cause instanceof Error ? cause.message : "Unable to save diagnostic."); setMessage("Check completed, but evidence was not recorded."); tone("critical"); }
    finally { setRunning(false); }
  }, [refresh]);

  const events = data?.events || [];
  return <main className="app-page"><div className="app-shell">
    <Link href="/super-admin" className="back-link"><ArrowLeft size={16} /> Super Admin dashboard</Link>
    <div className="page-title"><div><span className="section-kicker">SUPER ADMIN / EXPERIENCE INTELLIGENCE</span><h1>Platform Experience &amp; Soundbox</h1><p>Staging diagnostics, browser signals, recorded evidence, and audible alerts.</p></div><span className="account-role"><ShieldCheck size={15} /> Super Admin only</span></div>
    <section className="dashboard-card" aria-live="polite" style={{ marginBottom: 18 }}><div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 16, flexWrap: "wrap" }}><div><span className="section-kicker">STAGING DIAGNOSTICS</span><h2>{loading ? "Checking…" : data?.checks?.database === "reachable" ? "Database reachable" : "Review required"}</h2><p>{message}</p>{error && <p role="alert">{error}</p>}</div><div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}><button type="button" onClick={() => tone("success")}><Volume2 size={15} /> Test sound</button><button type="button" onClick={() => void refresh()} disabled={loading}><RefreshCw size={15} /> Refresh</button><button type="button" onClick={() => void run()} disabled={running || loading}><Activity size={15} /> {running ? "Testing…" : "Run diagnostics"}</button></div></div></section>
    <div className="metric-grid" style={{ marginBottom: 18 }}><div className="metric-card"><CheckCircle2 /><span>Recorded runs</span><strong>{events.length}</strong><small>Latest 30 events</small></div><div className="metric-card"><XCircle /><span>Failed checks</span><strong>{events.filter(e => e.result === "failed").length}</strong><small>Retained history</small></div><div className="metric-card"><AlertTriangle /><span>Warnings</span><strong>{events.filter(e => e.result === "warning").length}</strong><small>Retained history</small></div><div className="metric-card"><MonitorSmartphone /><span>Environment</span><strong>Staging</strong><small>No production transactions</small></div></div>
    <section className="dashboard-card" style={{ marginBottom: 18 }}><h2>What this version measures</h2><ul><li>Public health endpoint result and database reachability.</li><li>Elapsed time for the health request and browser navigation timing for this page.</li><li>Viewport dimensions and timestamped diagnostic history.</li><li>Local pass, warning, and failure alert tones.</li></ul><p><strong>Limitations:</strong> this increment does not yet run end-to-end buyer, seller, advertising, checkout, OTP, or sandbox-payment journeys. It does not confirm payment-provider uptime, physical soundbox hardware, or every user's real experience. A single browser timing is not a site-wide performance score.</p></section>
    <section className="dashboard-card"><div style={{ display: "flex", justifyContent: "space-between", gap: 12, alignItems: "center", flexWrap: "wrap" }}><div><h2>Diagnostic event history</h2><p>Newest first · {dateLabel(data?.timestamp)}</p></div><span className="account-role"><Clock3 size={15} /> Read-only history</span></div>{events.length === 0 ? <p>No diagnostic events recorded in this staging environment yet.</p> : <div style={{ display: "grid", gap: 12 }}>{events.map((event, index) => <article key={event._id || event.id || event.createdAt + index} style={{ border: "1px solid var(--border, #e5e7eb)", borderRadius: 12, padding: 14 }}><div style={{ display: "flex", justifyContent: "space-between", gap: 12, flexWrap: "wrap" }}><strong>{event.result.toUpperCase()} · {event.route}</strong><span>{dateLabel(event.createdAt)}</span></div><p>Request duration: {typeof event.durationMs === "number" ? event.durationMs + " ms" : "Not recorded"}{event.viewport ? " · Viewport " + event.viewport.width + " × " + event.viewport.height : ""}</p><ul>{event.details.map((detail, i) => <li key={i}>{detail}</li>)}</ul></article>)}</div>}</section>
  </div></main>;
}
