"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import {
  ArrowLeft, Activity, BarChart3, CalendarDays, CheckCircle2, Download,
  Eye, RefreshCw, Search, ShieldCheck, Sparkles, TrendingUp, Users
} from "lucide-react";

type Period = "daily" | "weekly" | "monthly" | "annual";
type Range = { period: Period; from: string; to: string };
type Daily = { date: string; pageViews: number; uniqueVisitorSessions: number; searchImpressions: number; searchClicks: number };
type PageRow = { path: string; pageViews: number };
type SearchRow = { query?: string; page?: string; clicks: number; impressions: number; ctr: number; position: number | null };
type SearchVisibility = {
  status: "connected" | "not_configured" | "unavailable";
  property: string | null;
  message: string;
  totals: { clicks: number; impressions: number; ctr: number; averagePosition: number | null };
  daily: Array<{ date: string; clicks: number; impressions: number; ctr: number; position: number | null }>;
  topQueries: SearchRow[];
  topPages: SearchRow[];
};
type Report = {
  period: Period;
  from: string;
  to: string;
  generatedAt: string;
  totals: {
    pageViews: number;
    uniqueVisitorSessions: number;
    searchImpressions: number;
    searchClicks: number;
    searchCtr: number;
    averageSearchPosition: number | null;
  };
  daily: Daily[];
  topPages: PageRow[];
  searchVisibility: SearchVisibility;
  visitorMeasurement: {
    status: string;
    description: string;
    rawEventRetentionDays: number;
    ipAddressesStoredInAnalytics: boolean;
    accountIdentifiersStoredInAnalytics: boolean;
  };
};
type SavedReport = {
  id: string;
  period: Period;
  from: string;
  to: string;
  createdAt: string | null;
  totals: Partial<Report["totals"]>;
  searchConsoleStatus: string;
  topPages: PageRow[];
};

function dateKey(date: Date) {
  return date.toISOString().slice(0, 10);
}

function defaultRange(period: Period): Range {
  const end = new Date();
  const start = new Date(end);
  if (period === "daily") {
    // Keep today only.
  } else if (period === "weekly") {
    start.setUTCDate(start.getUTCDate() - 6);
  } else if (period === "monthly") {
    start.setUTCDate(1);
    start.setUTCHours(0, 0, 0, 0);
  } else {
    start.setUTCMonth(0, 1);
    start.setUTCHours(0, 0, 0, 0);
  }
  return { period, from: dateKey(start), to: dateKey(end) };
}

function number(value: unknown) {
  return typeof value === "number" && Number.isFinite(value) ? value : 0;
}

function integer(value: unknown) {
  return Math.round(number(value)).toLocaleString("en-GH");
}

function percent(value: number) {
  return `${(number(value) * 100).toFixed(1)}%`;
}

function position(value: number | null) {
  return value === null || !Number.isFinite(value) ? "—" : value.toFixed(1);
}

function periodLabel(value: string) {
  return value.charAt(0).toUpperCase() + value.slice(1);
}

function periodTitle(value: Period) {
  return value === "daily" ? "Daily report" : value === "weekly" ? "Weekly report" : value === "monthly" ? "Monthly report" : "Annual report";
}

function statusLabel(value: string) {
  return value === "connected" ? "Connected" : value === "not_configured" ? "Setup required" : "Temporarily unavailable";
}

export default function AnalyticsIntelligenceCentre() {
  const [range, setRange] = useState<Range>(() => defaultRange("monthly"));
  const [report, setReport] = useState<Report | null>(null);
  const [savedReports, setSavedReports] = useState<SavedReport[]>([]);
  const [loading, setLoading] = useState(false);
  const [historyLoading, setHistoryLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [historyError, setHistoryError] = useState("");
  const [aiAnalysis, setAiAnalysis] = useState("");
  const [aiBusy, setAiBusy] = useState(false);
  const [aiMessage, setAiMessage] = useState("");

  const queryString = useMemo(() => {
    const params = new URLSearchParams({ period: range.period, from: range.from, to: range.to });
    return params.toString();
  }, [range]);

  const loadReport = useCallback(async () => {
    if (!range.from || !range.to) return;
    setLoading(true);
    setError("");
    try {
      const response = await fetch(`/api/super-admin/analytics/report?${queryString}`, { cache: "no-store" });
      const payload = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(payload.error || (response.status === 403 ? "Refresh your Super Admin MFA verification to view analytics." : "Unable to load analytics."));
      setReport(payload as Report);
    } catch (caught) {
      setReport(null);
      setError(caught instanceof Error ? caught.message : "Analytics report could not be loaded.");
    } finally {
      setLoading(false);
    }
  }, [queryString, range.from, range.to]);

  const loadHistory = useCallback(async () => {
    setHistoryLoading(true);
    setHistoryError("");
    try {
      const response = await fetch("/api/super-admin/analytics/reports", { cache: "no-store" });
      const payload = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(payload.error || "Unable to load saved reports.");
      setSavedReports(Array.isArray(payload.items) ? payload.items as SavedReport[] : []);
    } catch (caught) {
      setHistoryError(caught instanceof Error ? caught.message : "Saved report history could not be loaded.");
    } finally {
      setHistoryLoading(false);
    }
  }, []);

  useEffect(() => { void loadReport(); }, [loadReport]);
  useEffect(() => { void loadHistory(); }, [loadHistory]);

  async function generateAiAnalysis() {
    setAiBusy(true);
    setAiMessage("");
    setAiAnalysis("");
    try {
      const response = await fetch("/api/super-admin/analytics/ai", {
        method: "POST",
        headers: { "Content-Type": "application/json", Accept: "application/json" },
        cache: "no-store",
        body: JSON.stringify(range),
      });
      const payload = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(payload.error || "AI analysis could not be completed.");
      setAiAnalysis(typeof payload.analysis === "string" ? payload.analysis : "");
      setAiMessage("Analysis generated from the selected period's aggregated metrics.");
    } catch (caught) {
      setAiMessage(caught instanceof Error ? caught.message : "Kejetia AI Analyst is unavailable.");
    } finally {
      setAiBusy(false);
    }
  }

  async function saveReport() {
    setSaving(true);
    setError("");
    try {
      const response = await fetch("/api/super-admin/analytics/reports", {
        method: "POST",
        headers: { "Content-Type": "application/json", Accept: "application/json" },
        cache: "no-store",
        body: JSON.stringify(range),
      });
      const payload = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(payload.error || "Report snapshot could not be saved.");
      setSavedReports(current => [payload.item as SavedReport, ...current].slice(0, 24));
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Report snapshot could not be saved.");
    } finally {
      setSaving(false);
    }
  }

  function changePeriod(period: Period) {
    setRange(defaultRange(period));
    setAiAnalysis("");
    setAiMessage("");
  }

  function exportCsv() {
    window.location.assign(`/api/super-admin/analytics/report?${queryString}&format=csv`);
  }

  const latestDays = report?.daily.slice(-14) ?? [];
  const maxPageViews = Math.max(1, ...latestDays.map(day => day.pageViews));

  return <main className="app-page">
    <div className="app-shell">
      <Link className="back-link" href="/super-admin"><ArrowLeft size={16} /> Super Admin dashboard</Link>
      <header className="admin-dashboard-hero super-admin-dashboard-hero" style={{ marginBottom: 22 }}>
        <div className="admin-dashboard-hero-top">
          <span className="admin-dashboard-secure-label"><ShieldCheck size={14} /> Super Admin · Recent MFA required</span>
        </div>
        <div className="admin-dashboard-hero-content">
          <div className="admin-dashboard-hero-copy">
            <span className="admin-dashboard-eyebrow"><Sparkles size={14} /> ANALYTICS & AI INTELLIGENCE</span>
            <h1>Intelligence <span>Centre</span></h1>
            <p>Understand consented visitor activity, Google search visibility, marketplace signals and reporting trends from one secure workspace.</p>
            <div className="admin-dashboard-hero-meta">
              <span><ShieldCheck size={15} /> Aggregated data</span>
              <span><Activity size={15} /> Consent-aware measurement</span>
            </div>
          </div>
          <div className="admin-dashboard-hero-actions">
            <div className="admin-dashboard-role-card">
              <span className="admin-dashboard-role-icon"><BarChart3 size={21} /></span>
              <span><small>REPORT PERIOD</small><strong>{periodLabel(range.period)}</strong><em>{range.from} to {range.to}</em></span>
            </div>
            <button type="button" className="button button-primary" onClick={() => void loadReport()} disabled={loading} style={{ minHeight: 44 }}>
              <RefreshCw size={16} /> {loading ? "Refreshing…" : "Refresh report"}
            </button>
          </div>
        </div>
        <div className="admin-dashboard-brand-rule" aria-hidden="true"><span /></div>
      </header>

      <nav aria-label="Analytics Centre modules" style={{ display: "flex", gap: 8, flexWrap: "wrap", marginBottom: 18 }}>
        {[
          ["overview", "Overview"], ["visitors", "Visitor analytics"], ["search-visibility", "Search visibility"], ["ai-analyst", "Kejetia AI Analyst"], ["reports-calendar", "Reports & calendar"]
        ].map(([id, label]) => <a key={id} className="button button-soft" href={`#${id}`}>{label}</a>)}
      </nav>

      {error && <div className="form-message form-error" role="alert" style={{ marginBottom: 16 }}>
        {error} {error.toLowerCase().includes("mfa") || error.includes("verification") ? <Link href="/super-admin/step-up?next=%2Fsuper-admin%2Fanalytics" className="text-link">Verify sensitive actions</Link> : null}
      </div>}

      <section id="overview" aria-labelledby="analytics-overview-title" style={{ marginBottom: 26 }}>
        <div className="admin-dashboard-section-heading">
          <div><span className="admin-dashboard-eyebrow">MODULE 01</span><h2 id="analytics-overview-title">Executive overview</h2><p>Summary of the selected reporting window.</p></div>
          <span className="admin-dashboard-section-count">{range.from} – {range.to}</span>
        </div>
        <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(min(100%, 210px), 1fr))", gap: 14 }}>
          {[
            { title: "Page views", value: report ? integer(report.totals.pageViews) : "—", detail: "Public pages · consented only", icon: Eye },
            { title: "Visitor sessions", value: report ? integer(report.totals.uniqueVisitorSessions) : "—", detail: "Estimated unique browser sessions", icon: Users },
            { title: "Google search impressions", value: report?.searchVisibility.status === "connected" ? integer(report.totals.searchImpressions) : "—", detail: "Times eligible pages appeared in Google results", icon: Search },
            { title: "Google search clicks", value: report?.searchVisibility.status === "connected" ? integer(report.totals.searchClicks) : "—", detail: "Clicks from Google search results", icon: TrendingUp },
          ].map(item => {
            const Icon = item.icon;
            return <article key={item.title} className="admin-dashboard-panel-card is-available">
              <div className="admin-dashboard-panel-icon"><Icon size={20} /></div>
              <h3 style={{ marginBottom: 7 }}>{item.title}</h3>
              <div style={{ fontSize: 30, fontWeight: 800, lineHeight: 1.2, color: "var(--color-text, #20241f)", fontVariantNumeric: "tabular-nums" }}>{loading ? "…" : item.value}</div>
              <p className="admin-dashboard-panel-description" style={{ marginTop: 8 }}>{item.detail}</p>
            </article>;
          })}
        </div>
      </section>

      <section id="visitors" aria-labelledby="analytics-visitors-title" style={{ marginBottom: 28 }}>
        <div className="admin-dashboard-section-heading">
          <div><span className="admin-dashboard-eyebrow">MODULE 02</span><h2 id="analytics-visitors-title">Visitor analytics</h2><p>First-party public-page measurement, only after analytics consent.</p></div>
          <span className="admin-dashboard-section-count"><ShieldCheck size={14} /> Privacy-aware</span>
        </div>
        <div className="dashboard-card" style={{ padding: 18, marginBottom: 14 }}>
          <div style={{ display: "flex", justifyContent: "space-between", flexWrap: "wrap", gap: 10, alignItems: "center" }}>
            <div><strong>Measurement policy</strong><p style={{ margin: "6px 0 0", color: "var(--muted, #626b65)" }}>{report?.visitorMeasurement.description || "Visitor measurement is enabled only for visitors who have opted into optional analytics."}</p></div>
            <Link href="/cookies" className="button button-soft">Cookie preferences</Link>
          </div>
          <div style={{ display: "flex", flexWrap: "wrap", gap: 8, marginTop: 12 }}>
            <span className="admin-dashboard-panel-status available">No IP addresses in analytics records</span>
            <span className="admin-dashboard-panel-status available">No account IDs in analytics records</span>
            <span className="admin-dashboard-panel-status available">Raw events retained for 90 days</span>
          </div>
        </div>
        <div className="dashboard-card" style={{ padding: 18, marginBottom: 14 }}>
          <h3 style={{ marginTop: 0 }}>Visitor trend · last 14 days in selected period</h3>
          {latestDays.length === 0 ? <p style={{ color: "var(--muted, #626b65)" }}>No consented analytics events have been recorded for these dates yet.</p> : <div style={{ display: "grid", gap: 8 }}>
            {latestDays.map(day => <div key={day.date} style={{ display: "grid", gridTemplateColumns: "96px minmax(80px, 1fr) 90px", gap: 10, alignItems: "center" }}>
              <small>{day.date}</small>
              <div aria-label={`${day.pageViews} page views`} style={{ height: 12, background: "var(--surface-muted, #f1f2f0)", borderRadius: 999, overflow: "hidden" }}>
                <div style={{ height: "100%", width: `${Math.max(day.pageViews > 0 ? 2 : 0, day.pageViews / maxPageViews * 100)}%`, background: "var(--color-primary, #ff6a00)", borderRadius: 999 }} />
              </div>
              <strong style={{ textAlign: "right", fontVariantNumeric: "tabular-nums" }}>{integer(day.pageViews)} views</strong>
            </div>)}
          </div>}
        </div>
        <div className="dashboard-card" style={{ padding: 18 }}>
          <h3 style={{ marginTop: 0 }}>Most-viewed public pages</h3>
          {report?.topPages.length ? <div style={{ overflowX: "auto" }}><table style={{ width: "100%", borderCollapse: "collapse", textAlign: "left" }}>
            <thead><tr><th style={{ padding: "10px 8px" }}>Public page</th><th style={{ padding: "10px 8px", textAlign: "right" }}>Page views</th></tr></thead>
            <tbody>{report.topPages.map(row => <tr key={row.path} style={{ borderTop: "1px solid var(--border, #e6e8e5)" }}><td style={{ padding: "10px 8px", overflowWrap: "anywhere" }}>{row.path}</td><td style={{ padding: "10px 8px", textAlign: "right", fontVariantNumeric: "tabular-nums" }}>{integer(row.pageViews)}</td></tr>)}</tbody>
          </table></div> : <p style={{ color: "var(--muted, #626b65)" }}>Top pages will appear when consented visits arrive.</p>}
        </div>
      </section>

      <section id="search-visibility" aria-labelledby="analytics-search-title" style={{ marginBottom: 28 }}>
        <div className="admin-dashboard-section-heading">
          <div><span className="admin-dashboard-eyebrow">MODULE 03</span><h2 id="analytics-search-title">Search-engine visibility</h2><p>Google Search Console impressions, clicks, click-through rate and average position.</p></div>
          <span className={`admin-dashboard-panel-status ${report?.searchVisibility.status === "connected" ? "available" : ""}`}>{report ? statusLabel(report.searchVisibility.status) : "Loading"}</span>
        </div>
        {report?.searchVisibility.status === "not_configured" ? <div className="dashboard-card" style={{ padding: 18 }}>
          <div className="card-heading"><Search size={23} /><div><h3>Connect Google Search Console</h3><p>Real search impressions and clicks require access to a verified property.</p></div></div>
          <p>{report.searchVisibility.message}</p>
          <ol style={{ paddingLeft: 22, lineHeight: 1.8 }}>
            <li>Verify <strong>kejetiaonlinemall.com</strong> or the preferred URL-prefix property in Google Search Console.</li>
            <li>Create a service account in Google Cloud and grant its email read-only access to that Search Console property.</li>
            <li>Set <code>SEARCH_CONSOLE_SITE_URL</code> and <code>GOOGLE_SEARCH_CONSOLE_SERVICE_ACCOUNT_JSON</code> as server-side Render environment variables. Never use a <code>NEXT_PUBLIC_</code> variable for credentials.</li>
          </ol>
          <p style={{ color: "var(--muted, #626b65)" }}>This integration reports Google Search Console data; it does not claim to measure every search engine. A connected property can still return no rows if Google has no data for the selected period.</p>
        </div> : null}
        {report?.searchVisibility.status === "unavailable" ? <div className="form-message form-error" role="status">{report.searchVisibility.message}</div> : null}
        {report?.searchVisibility.status === "connected" ? <>
          <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(min(100%, 180px), 1fr))", gap: 14, marginBottom: 14 }}>
            {[
              ["Impressions", integer(report.searchVisibility.totals.impressions)],
              ["Clicks", integer(report.searchVisibility.totals.clicks)],
              ["Click-through rate", percent(report.searchVisibility.totals.ctr)],
              ["Average position", position(report.searchVisibility.totals.averagePosition)],
            ].map(([label, value]) => <article key={label} className="admin-dashboard-panel-card is-available"><h3>{label}</h3><strong style={{ fontSize: 27, fontVariantNumeric: "tabular-nums" }}>{value}</strong></article>)}
          </div>
          <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(min(100%, 320px), 1fr))", gap: 14 }}>
            <div className="dashboard-card" style={{ padding: 18 }}>
              <h3 style={{ marginTop: 0 }}>Top search queries</h3>
              {report.searchVisibility.topQueries.length ? <div style={{ overflowX: "auto" }}><table style={{ width: "100%", borderCollapse: "collapse", textAlign: "left" }}><thead><tr><th style={{ padding: 8 }}>Query</th><th style={{ padding: 8 }}>Impressions</th><th style={{ padding: 8 }}>Clicks</th></tr></thead><tbody>{report.searchVisibility.topQueries.map((row, index) => <tr key={`${row.query}-${index}`} style={{ borderTop: "1px solid var(--border, #e6e8e5)" }}><td style={{ padding: 8, overflowWrap: "anywhere" }}>{row.query}</td><td style={{ padding: 8 }}>{integer(row.impressions)}</td><td style={{ padding: 8 }}>{integer(row.clicks)}</td></tr>)}</tbody></table></div> : <p>No query rows were returned for this period.</p>}
            </div>
            <div className="dashboard-card" style={{ padding: 18 }}>
              <h3 style={{ marginTop: 0 }}>Top landing pages from search</h3>
              {report.searchVisibility.topPages.length ? <div style={{ overflowX: "auto" }}><table style={{ width: "100%", borderCollapse: "collapse", textAlign: "left" }}><thead><tr><th style={{ padding: 8 }}>Page</th><th style={{ padding: 8 }}>Impressions</th><th style={{ padding: 8 }}>Clicks</th></tr></thead><tbody>{report.searchVisibility.topPages.map((row, index) => <tr key={`${row.page}-${index}`} style={{ borderTop: "1px solid var(--border, #e6e8e5)" }}><td style={{ padding: 8, overflowWrap: "anywhere" }}>{row.page}</td><td style={{ padding: 8 }}>{integer(row.impressions)}</td><td style={{ padding: 8 }}>{integer(row.clicks)}</td></tr>)}</tbody></table></div> : <p>No page rows were returned for this period.</p>}
            </div>
          </div>
        </> : null}
      </section>

      <section id="ai-analyst" aria-labelledby="analytics-ai-title" style={{ marginBottom: 28 }}>
        <div className="admin-dashboard-section-heading">
          <div><span className="admin-dashboard-eyebrow">MODULE 04</span><h2 id="analytics-ai-title">Kejetia AI Analyst</h2><p>On-demand insight from aggregated metrics, with clear caveats when data sources are missing.</p></div>
          <span className="admin-dashboard-section-count"><Sparkles size={14} /> Gemini-powered</span>
        </div>
        <div className="dashboard-card" style={{ padding: 18 }}>
          <p>The analyst receives only report totals, daily aggregates and public page paths—never IP addresses, account identifiers, raw visitor IDs or order-level records.</p>
          <button type="button" className="button button-primary" disabled={aiBusy || loading || !report} onClick={() => void generateAiAnalysis()} style={{ minHeight: 44 }}>
            <Sparkles size={16} /> {aiBusy ? "Analysing…" : "Generate AI analysis"}
          </button>
          {aiMessage && <p role="status" style={{ marginTop: 12, lineHeight: 1.5 }}>{aiMessage}</p>}
          {aiAnalysis && <div style={{ marginTop: 12, border: "1px solid var(--border, #e6e8e5)", borderRadius: 12, padding: 16, whiteSpace: "pre-wrap", overflowWrap: "anywhere", lineHeight: 1.7 }}>{aiAnalysis}</div>}
          <small style={{ display: "block", marginTop: 12, color: "var(--muted, #626b65)" }}>AI recommendations are decision support, not guaranteed outcomes. Verify important findings against source reports before acting.</small>
        </div>
      </section>

      <section id="reports-calendar" aria-labelledby="analytics-reports-title" style={{ marginBottom: 28 }}>
        <div className="admin-dashboard-section-heading">
          <div><span className="admin-dashboard-eyebrow">MODULE 05</span><h2 id="analytics-reports-title">Reports & calendar</h2><p>Choose a daily, weekly, monthly or annual window, export CSV, or save a snapshot for the report history.</p></div>
          <span className="admin-dashboard-section-count"><CalendarDays size={14} /> Calendar reporting</span>
        </div>
        <div className="dashboard-card" style={{ padding: 18, marginBottom: 14 }}>
          <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(min(100%, 180px), 1fr))", gap: 12, alignItems: "end" }}>
            <label style={{ display: "grid", gap: 6, fontWeight: 600 }}>Report period
              <select value={range.period} onChange={event => changePeriod(event.target.value as Period)} style={{ minHeight: 44, border: "1px solid var(--border, #d3d8d3)", borderRadius: 10, padding: "8px 10px", background: "#fff" }}>
                <option value="daily">Daily</option><option value="weekly">Weekly</option><option value="monthly">Monthly</option><option value="annual">Annual</option>
              </select>
            </label>
            <label style={{ display: "grid", gap: 6, fontWeight: 600 }}>Start date
              <input type="date" value={range.from} max={range.to || undefined} onChange={event => { setRange(current => ({ ...current, from: event.target.value })); setAiAnalysis(""); }} style={{ minHeight: 44, border: "1px solid var(--border, #d3d8d3)", borderRadius: 10, padding: "8px 10px", background: "#fff" }} />
            </label>
            <label style={{ display: "grid", gap: 6, fontWeight: 600 }}>End date
              <input type="date" value={range.to} min={range.from || undefined} max={dateKey(new Date())} onChange={event => { setRange(current => ({ ...current, to: event.target.value })); setAiAnalysis(""); }} style={{ minHeight: 44, border: "1px solid var(--border, #d3d8d3)", borderRadius: 10, padding: "8px 10px", background: "#fff" }} />
            </label>
          </div>
          <div style={{ display: "flex", flexWrap: "wrap", gap: 10, marginTop: 14 }}>
            <button type="button" className="button button-primary" disabled={loading || !range.from || !range.to} onClick={() => void loadReport()}><RefreshCw size={15} /> {loading ? "Loading…" : "Run report"}</button>
            <button type="button" className="button button-soft" disabled={!report || loading} onClick={exportCsv}><Download size={15} /> Export CSV</button>
            <button type="button" className="button button-soft" disabled={!report || saving || loading} onClick={() => void saveReport()}><CheckCircle2 size={15} /> {saving ? "Saving…" : "Save report snapshot"}</button>
          </div>
          {report && <p style={{ marginBottom: 0, color: "var(--muted, #626b65)" }}>{periodTitle(range.period)} · {report.from} to {report.to} · Generated {new Date(report.generatedAt).toLocaleString("en-GH")}</p>}
        </div>
        <div className="dashboard-card" style={{ padding: 18, marginBottom: 14 }}>
          <h3 style={{ marginTop: 0 }}>Period totals</h3>
          {report ? <div style={{ overflowX: "auto" }}><table style={{ width: "100%", borderCollapse: "collapse", textAlign: "left" }}>
            <thead><tr><th style={{ padding: 10 }}>Date</th><th style={{ padding: 10 }}>Page views</th><th style={{ padding: 10 }}>Visitor sessions</th><th style={{ padding: 10 }}>Search impressions</th><th style={{ padding: 10 }}>Search clicks</th></tr></thead>
            <tbody>{report.daily.map(day => <tr key={day.date} style={{ borderTop: "1px solid var(--border, #e6e8e5)" }}><td style={{ padding: 10 }}>{day.date}</td><td style={{ padding: 10 }}>{integer(day.pageViews)}</td><td style={{ padding: 10 }}>{integer(day.uniqueVisitorSessions)}</td><td style={{ padding: 10 }}>{report.searchVisibility.status === "connected" ? integer(day.searchImpressions) : "—"}</td><td style={{ padding: 10 }}>{report.searchVisibility.status === "connected" ? integer(day.searchClicks) : "—"}</td></tr>)}</tbody>
          </table></div> : <p>Run a report to see calendar-based results.</p>}
        </div>
        <div className="dashboard-card" style={{ padding: 18 }}>
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: 10 }}>
            <h3 style={{ margin: 0 }}>Saved report snapshots</h3>
            <button className="button button-soft" type="button" onClick={() => void loadHistory()} disabled={historyLoading}><RefreshCw size={14} /> {historyLoading ? "Loading…" : "Refresh history"}</button>
          </div>
          {historyError && <p role="status" className="form-message form-error">{historyError}</p>}
          {savedReports.length === 0 && !historyLoading ? <p style={{ color: "var(--muted, #626b65)" }}>Saved reports will appear here. Snapshots are automatically removed after two years.</p> : <div style={{ display: "grid", gap: 10, marginTop: 12 }}>
            {savedReports.map(item => <article key={item.id} style={{ border: "1px solid var(--border, #e6e8e5)", borderRadius: 12, padding: 13 }}>
              <div style={{ display: "flex", justifyContent: "space-between", gap: 10, flexWrap: "wrap" }}>
                <strong>{periodTitle(item.period)} · {item.from} to {item.to}</strong>
                <small>{item.createdAt ? new Date(item.createdAt).toLocaleString("en-GH") : "Time unavailable"}</small>
              </div>
              <div style={{ display: "flex", flexWrap: "wrap", gap: 16, marginTop: 8 }}>
                <span>Page views: <strong>{integer(item.totals.pageViews)}</strong></span>
                <span>Visitor sessions: <strong>{integer(item.totals.uniqueVisitorSessions)}</strong></span>
                <span>Google impressions: <strong>{item.searchConsoleStatus === "connected" ? integer(item.totals.searchImpressions) : "Not connected"}</strong></span>
              </div>
              <button type="button" className="button button-soft" style={{ marginTop: 10 }} onClick={() => { setRange({ period: item.period, from: item.from, to: item.to }); setAiAnalysis(""); setAiMessage(""); }}>Open this period</button>
            </article>)}
          </div>}
          <small style={{ display: "block", marginTop: 12, color: "var(--muted, #626b65)" }}>Snapshots retain aggregate statistics and top public paths only, not raw visitor events or personal identifiers.</small>
        </div>
      </section>
    </div>
  </main>;
}
