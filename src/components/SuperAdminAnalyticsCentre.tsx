"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { Activity, BarChart3, CalendarDays, Download, Eye, FileText, RefreshCw, Search, Sparkles, Users } from "lucide-react";

type AnalyticsData = {
  period: string;
  range: { from: string; to: string };
  analytics: { visitors: number; sessions: number; pageViews: number; productViews: number; searches: number; contactClicks: number; addToCart: number; checkouts: number; trackedPurchases: number; signUps: number; conversionRate: number; available: boolean };
  topPages: { path: string; views: number; uniqueVisitors: number }[];
  trafficSources: { source: string; visits: number }[];
  devices: { device: string; views: number }[];
  marketplace: { paidOrders: number; activeListings: number; approvedSellers: number; grossSalesGhs: number; platformFeesGhs: number };
  integrationStatus: { firstPartyAnalytics: string; searchConsole: string };
};
type SearchData = { configured: boolean; connected?: boolean; message?: string; rows: { query: string; clicks: number; impressions: number; ctr: number; averagePosition: number }[] };
type AnalystData = { aiSummary: string; analystMode: string; evidence: Record<string, unknown>; limitations: string[]; insights: { severity: string; title: string; explanation: string; recommendation: string }[] };
type ReportData = { reportId: string; title: string; period: string; from: string; to: string; createdAt: string; status: string; metrics: Record<string, number>; caveat: string };

const periods = [
  { value: "daily", label: "Daily" }, { value: "weekly", label: "Weekly" },
  { value: "monthly", label: "Monthly" }, { value: "quarterly", label: "Quarterly" },
  { value: "annual", label: "Annual" }, { value: "30days", label: "Last 30 days" }
];
const cardStyle: React.CSSProperties = { background: "#fff", border: "1px solid #e8e8e8", borderRadius: 16, padding: 18, minWidth: 0, boxShadow: "0 4px 18px rgba(20,20,20,.035)" };
const labelStyle: React.CSSProperties = { color: "#626262", fontSize: 13, fontWeight: 600, display: "block", marginBottom: 8 };
const headingStyle: React.CSSProperties = { fontSize: 22, fontWeight: 800, letterSpacing: "-.025em", margin: "0 0 8px", color: "#171717" };
const numberStyle: React.CSSProperties = { display: "block", fontSize: 28, fontWeight: 800, letterSpacing: "-.04em", lineHeight: 1.25, color: "#191919" };
const subStyle: React.CSSProperties = { color: "#666", fontSize: 12, marginTop: 7, lineHeight: 1.5 };
const buttonStyle: React.CSSProperties = { border: 0, borderRadius: 10, padding: "10px 14px", background: "#F36F21", color: "#202124", fontWeight: 750, display: "inline-flex", alignItems: "center", justifyContent: "center", gap: 8, cursor: "pointer" };

function fmt(value: number) { return new Intl.NumberFormat("en-GH", { maximumFractionDigits: 0 }).format(value || 0); }
function money(value: number) { return new Intl.NumberFormat("en-GH", { style: "currency", currency: "GHS", maximumFractionDigits: 2 }).format(value || 0); }
function date(value: string) { return new Date(value).toLocaleDateString("en-GH", { day: "2-digit", month: "short", year: "numeric", timeZone: "UTC" }); }

export default function SuperAdminAnalyticsCentre() {
  const [period, setPeriod] = useState("30days");
  const [data, setData] = useState<AnalyticsData | null>(null);
  const [search, setSearch] = useState<SearchData | null>(null);
  const [analyst, setAnalyst] = useState<AnalystData | null>(null);
  const [reports, setReports] = useState<ReportData[]>([]);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("Loading verified analytics…");
  const [searchMessage, setSearchMessage] = useState("Search Console has not been checked yet.");
  const [analystMessage, setAnalystMessage] = useState("");
  const [reportMessage, setReportMessage] = useState("");
  const [pixelStatus, setPixelStatus] = useState<"consent-required" | "loading" | "loaded" | "failed" | "revoked">("consent-required");

  useEffect(() => {
    type PixelStatus = "consent-required" | "loading" | "loaded" | "failed" | "revoked";
    const getInitialStatus = (): PixelStatus => {
      const current = window.__kejetiaMetaPixelStatus;
      if (current) return current;
      try {
        const preferences = JSON.parse(window.localStorage.getItem("kejetia-cookie-preferences") || "null");
        return preferences?.advertising === true ? "loading" : "consent-required";
      } catch {
        return "consent-required";
      }
    };
    const syncStatus = (event?: Event) => {
      const detail = (event as CustomEvent<PixelStatus> | undefined)?.detail;
      setPixelStatus(detail || getInitialStatus());
    };
    syncStatus();
    window.addEventListener("kejetia-meta-pixel-status", syncStatus);
    return () => window.removeEventListener("kejetia-meta-pixel-status", syncStatus);
  }, []);

  const refresh = useCallback(async () => {
    setBusy(true); setMessage("Loading verified analytics…");
    try {
      const response = await fetch("/api/super-admin/analytics?period=" + encodeURIComponent(period), { cache: "no-store" });
      const payload = await response.json();
      if (!response.ok) throw new Error(payload.error || "Unable to load analytics.");
      setData(payload as AnalyticsData); setMessage("");
      setReports(Array.isArray(payload.reports) ? payload.reports as ReportData[] : []);
    } catch (error) { setData(null); setMessage(error instanceof Error ? error.message : "Analytics is temporarily unavailable."); }
    finally { setBusy(false); }
  }, [period]);
  useEffect(() => { void refresh(); }, [refresh]);

  async function loadSearchConsole() {
    setSearchMessage("Connecting to Google Search Console…");
    try {
      const response = await fetch("/api/super-admin/search-console", { cache: "no-store" });
      const payload = await response.json() as SearchData;
      setSearch(payload); setSearchMessage(payload.message || (payload.connected ? "Search Console data loaded." : "Search Console is not connected."));
    } catch { setSearchMessage("Search Console is temporarily unavailable."); }
  }
  async function runAnalyst() {
    setAnalystMessage("Analysing aggregated marketplace signals…");
    try {
      const response = await fetch("/api/super-admin/ai-analyst", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ period }), cache: "no-store" });
      const payload = await response.json();
      if (!response.ok) throw new Error(payload.error || "Analyst could not run.");
      setAnalyst(payload as AnalystData); setAnalystMessage("");
    } catch (error) { setAnalystMessage(error instanceof Error ? error.message : "Analyst is temporarily unavailable."); }
  }
  async function generateReport() {
    setReportMessage("Generating report snapshot…");
    try {
      const response = await fetch("/api/super-admin/reports?period=" + encodeURIComponent(period), { method: "POST", cache: "no-store", headers: { Accept: "application/json" } });
      const payload = await response.json();
      if (!response.ok) throw new Error(payload.error || "Report generation failed.");
      setReportMessage("Report saved successfully.");
      setReports(current => [payload as ReportData, ...current].slice(0, 20));
    } catch (error) { setReportMessage(error instanceof Error ? error.message : "Report generation failed."); }
  }
  function exportCsv() {
    if (!data) return;
    const rows: (string | number)[][] = [
      ["Kejetia Market Analytics Report", period], ["From", data.range.from], ["To", data.range.to], [],
      ["Metric", "Value"], ["Consented unique visitors", data.analytics.visitors], ["Sessions", data.analytics.sessions],
      ["Page views", data.analytics.pageViews], ["Product views", data.analytics.productViews], ["Internal searches", data.analytics.searches], ["Vendor contact clicks", data.analytics.contactClicks],
      ["Legacy cart events", data.analytics.addToCart], ["Legacy checkout starts", data.analytics.checkouts], ["Tracked purchases", data.analytics.trackedPurchases],
      ["Sign ups", data.analytics.signUps], ["Paid orders", data.marketplace.paidOrders], ["Active listings", data.marketplace.activeListings],
      ["Approved sellers", data.marketplace.approvedSellers], ["Gross sales (GHS)", data.marketplace.grossSalesGhs], ["Platform fees (GHS)", data.marketplace.platformFeesGhs],
      [], ["Top page", "Views", "Unique visitors"], ...data.topPages.map(row => [row.path, row.views, row.uniqueVisitors])
    ];
    const csv = rows.map(row => row.map(value => '"' + String(value ?? "").replace(/"/g, '""') + '"').join(",")).join("\r\n");
    const url = URL.createObjectURL(new Blob(["\ufeff" + csv], { type: "text/csv;charset=utf-8" }));
    const link = document.createElement("a"); link.href = url; link.download = "kejetia-analytics-" + period + ".csv"; link.click(); URL.revokeObjectURL(url);
  }

  return <main className="app-page admin-dashboard-orange"><div className="app-shell" style={{ paddingTop: 28, paddingBottom: 56 }}>
    <header style={{ background: "linear-gradient(125deg,#171717 0%,#29211c 60%,#6c2e00 100%)", borderRadius: 22, padding: "clamp(22px,4vw,38px)", color: "#fff", marginBottom: 22, boxShadow: "0 16px 40px rgba(0,0,0,.12)" }}>
      <span style={{ display: "inline-flex", gap: 8, alignItems: "center", color: "#ffd2b2", fontWeight: 800, fontSize: 12, letterSpacing: ".1em" }}><Sparkles size={15}/> KEJETIA MARKET · INTELLIGENCE</span>
      <h1 style={{ fontSize: "clamp(28px,4vw,42px)", lineHeight: 1.08, letterSpacing: "-.04em", margin: "14px 0 10px", fontWeight: 850, color: "#fff" }}>Analytics &amp; AI Intelligence Centre</h1>
      <p style={{ maxWidth: 760, color: "#f2e8e1", lineHeight: 1.65, margin: 0 }}>Understand search visibility, consenting visitors, marketplace performance and reporting trends from one secure Super Admin workspace.</p>
      <div style={{ display: "flex", flexWrap: "wrap", gap: 10, marginTop: 22 }}>
        <label style={{ display: "flex", alignItems: "center", gap: 10, color: "#fff", fontWeight: 700 }}>Reporting period
          <select value={period} onChange={event => setPeriod(event.target.value)} style={{ borderRadius: 9, padding: "10px 12px", background: "#fff", color: "#222", border: "1px solid #fff", fontWeight: 700 }}>
            {periods.map(option => <option key={option.value} value={option.value}>{option.label}</option>)}
          </select>
        </label>
        <button type="button" onClick={() => void refresh()} disabled={busy} style={{ ...buttonStyle, background: "#fff", color: "#171717" }}><RefreshCw size={15}/>{busy ? "Refreshing…" : "Refresh data"}</button>
        <button type="button" onClick={exportCsv} disabled={!data} style={{ ...buttonStyle, background: "#F36F21" }}><Download size={15}/> Export CSV</button>
        <button type="button" onClick={() => window.print()} style={{ ...buttonStyle, background: "transparent", border: "1px solid #bdb2aa" }}><FileText size={15}/> Print / Save PDF</button>
      </div>
    </header>

    {message && <p role="status" style={{ ...cardStyle, color: "#5b4a3f" }}>{message}</p>}
    <section aria-labelledby="meta-pixel-status-heading" style={{ ...cardStyle, marginBottom: 18, borderColor: pixelStatus === "loaded" ? "#b8e4c6" : pixelStatus === "failed" ? "#f1c1b8" : "#ffe0c9", background: pixelStatus === "loaded" ? "#f2fbf5" : pixelStatus === "failed" ? "#fff5f3" : "#fff8f2" }}>
      <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 14, flexWrap: "wrap" }}>
        <div style={{ minWidth: 0, flex: "1 1 280px" }}>
          <h2 id="meta-pixel-status-heading" style={{ ...headingStyle, fontSize: 17, display: "flex", alignItems: "center", gap: 8 }}><Activity size={19} color="#F36F21"/> Meta Pixel tracking</h2>
          <p style={{ ...subStyle, marginBottom: 6 }}>Pixel ID: 1126045026692581 · Status applies to this browser session, not every visitor.</p>
          <p role="status" aria-live="polite" style={{ margin: 0, color: pixelStatus === "failed" ? "#9d2e1b" : pixelStatus === "loaded" ? "#146c38" : "#5c514a", fontSize: 13, lineHeight: 1.6, fontWeight: 650 }}>
            {pixelStatus === "loaded" && "Loaded — advertising consent is enabled and the Meta Pixel script loaded successfully in this browser."}
            {pixelStatus === "loading" && "Loading — waiting for the Meta Pixel script to finish loading."}
            {pixelStatus === "failed" && "Load failed — the browser, network, extension, or Content Security Policy may be blocking Meta Pixel. Open the public storefront to retry after checking consent and connectivity."}
            {pixelStatus === "revoked" && "Consent withdrawn — Meta Pixel tracking is disabled in this browser."}
            {pixelStatus === "consent-required" && "Not loaded — this browser has not granted advertising-cookie consent. Meta Pixel stays disabled until advertising consent is enabled."}
          </p>
        </div>
        {pixelStatus === "failed" && <Link href="/" style={buttonStyle}>Open public storefront to retry</Link>}
      </div>
    </section>
    {data && <>
      <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 12, flexWrap: "wrap", margin: "0 0 12px" }}>
        <div><h2 style={headingStyle}>Performance overview</h2><p style={{ margin: 0, color: "#666", fontSize: 13 }}>{date(data.range.from)} – {date(data.range.to)} · Values are sourced from current database records.</p></div>
        <span style={{ background: data.analytics.available ? "#e8f7ed" : "#fff1e5", color: data.analytics.available ? "#146c38" : "#F36F21", padding: "7px 11px", borderRadius: 999, fontSize: 12, fontWeight: 800 }}>{data.analytics.available ? "Analytics collecting" : "Awaiting consented traffic"}</span>
      </div>
      <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit,minmax(min(100%,190px),1fr))", gap: 12, marginBottom: 24 }}>
        {[
          { label: "Consented unique visitors", value: fmt(data.analytics.visitors), note: "Pseudonymous, consented visitors", icon: Users },
          { label: "Sessions", value: fmt(data.analytics.sessions), note: "First-party session identifiers", icon: Activity },
          { label: "Page views", value: fmt(data.analytics.pageViews), note: "URL query strings excluded", icon: Eye },
          { label: "Product views", value: fmt(data.analytics.productViews), note: "Tracked product detail events", icon: BarChart3 },
          { label: "Internal searches", value: fmt(data.analytics.searches), note: "Search events collected", icon: Search },
          { label: "Vendor contact clicks", value: fmt(data.analytics.contactClicks), note: "Phone, WhatsApp and product-message actions", icon: Activity },
          { label: "Paid orders", value: fmt(data.marketplace.paidOrders), note: "Marketplace order records", icon: FileText },
          { label: "Gross sales", value: money(data.marketplace.grossSalesGhs), note: "GHS · financial ledger", icon: BarChart3 },
          { label: "Platform fees", value: money(data.marketplace.platformFeesGhs), note: "GHS · financial ledger", icon: Activity }
        ].map(item => { const Icon = item.icon; return <article key={item.label} style={cardStyle}><Icon size={19} color="#F36F21"/><span style={{ ...labelStyle, marginTop: 13 }}>{item.label}</span><strong style={{ ...numberStyle, fontSize: 25 }}>{item.value}</strong><p style={subStyle}>{item.note}</p></article>; })}
      </div>

      <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit,minmax(min(100%,320px),1fr))", gap: 16, marginBottom: 24 }}>
        <section style={cardStyle}><h2 style={headingStyle}>Top landing and content pages</h2><p style={subStyle}>Most viewed paths from consented first-party page-view events.</p>
          {data.topPages.length ? <div style={{ overflowX: "auto" }}><table style={{ width: "100%", borderCollapse: "collapse", fontSize: 13 }}><thead><tr><th align="left" style={{ padding: "10px 6px", color: "#666" }}>Page path</th><th align="right" style={{ padding: "10px 6px", color: "#666" }}>Views</th><th align="right" style={{ padding: "10px 6px", color: "#666" }}>Visitors</th></tr></thead><tbody>{data.topPages.map(row => <tr key={row.path}><td style={{ borderTop: "1px solid #eee", padding: "11px 6px", overflowWrap: "anywhere" }}>{row.path}</td><td align="right" style={{ borderTop: "1px solid #eee", padding: "11px 6px", fontWeight: 800 }}>{fmt(row.views)}</td><td align="right" style={{ borderTop: "1px solid #eee", padding: "11px 6px" }}>{fmt(row.uniqueVisitors)}</td></tr>)}</tbody></table></div> : <p style={subStyle}>No page-view records yet. Visitors who have not opted into analytics are intentionally excluded.</p>}
        </section>
        <section style={cardStyle}><h2 style={headingStyle}>Traffic sources &amp; devices</h2><p style={subStyle}>Source labels are reduced to host or campaign identifiers; no full referrer URLs are stored.</p>
          {[...data.trafficSources.map(row => ({ label: row.source, value: row.visits, group: "Source" })), ...data.devices.map(row => ({ label: row.device, value: row.views, group: "Device" }))].length ? <div style={{ display: "grid", gap: 10 }}>{[...data.trafficSources.map(row => ({ label: row.source, value: row.visits, group: "Source" })), ...data.devices.map(row => ({ label: row.device, value: row.views, group: "Device" }))].map((row, index) => <div key={row.group + row.label} style={{ display: "grid", gridTemplateColumns: "1fr auto", gap: 8, alignItems: "center" }}><span style={{ fontSize: 13, color: "#555" }}>{row.group} · {row.label}</span><strong style={{ fontSize: 13 }}>{fmt(row.value)}</strong><span style={{ gridColumn: "1 / -1", height: 5, borderRadius: 99, background: "#f1f1f1", overflow: "hidden" }}><span style={{ display: "block", height: "100%", width: (row.value / Math.max(1, ...data.trafficSources.map(item => item.visits), ...data.devices.map(item => item.views)) * 100) + "%", background: index < data.trafficSources.length ? "#F36F21" : "#3d3d3d" }}/></span></div>)}</div> : <p style={subStyle}>No consented source/device records available for this period.</p>}
          <p style={subStyle}>Catalogue: {fmt(data.marketplace.activeListings)} active listings · Sellers: {fmt(data.marketplace.approvedSellers)} approved</p>
        </section>
      </div>
    </>}

    <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit,minmax(min(100%,340px),1fr))", gap: 16, marginBottom: 24 }}>
      <section style={cardStyle}>
        <div style={{ display: "flex", alignItems: "center", gap: 10 }}><Search color="#F36F21" size={22}/><h2 style={headingStyle}>Search engine visibility</h2></div>
        <p style={subStyle}>Google Search Console reports measured clicks, impressions, CTR and average position. Search performance usually has a reporting delay.</p>
        <button type="button" style={buttonStyle} onClick={() => void loadSearchConsole()}><RefreshCw size={15}/> Check Search Console</button>
        <p role="status" style={{ ...subStyle, marginTop: 12 }}>{searchMessage}</p>
        {search?.connected && <div style={{ overflowX: "auto" }}><table style={{ width: "100%", borderCollapse: "collapse", fontSize: 12 }}><thead><tr>{["Search query","Clicks","Impressions","CTR","Avg. position"].map(title => <th key={title} align={title === "Search query" ? "left" : "right"} style={{ padding: "8px 5px", borderBottom: "1px solid #eee" }}>{title}</th>)}</tr></thead><tbody>{search.rows.map(row => <tr key={row.query}><td style={{ padding: "9px 5px", borderBottom: "1px solid #f2f2f2" }}>{row.query}</td><td align="right">{fmt(row.clicks)}</td><td align="right">{fmt(row.impressions)}</td><td align="right">{row.ctr}%</td><td align="right">{row.averagePosition}</td></tr>)}</tbody></table></div>}
      </section>
      <section style={cardStyle}>
        <div style={{ display: "flex", alignItems: "center", gap: 10 }}><Sparkles color="#F36F21" size={22}/><h2 style={headingStyle}>Kejetia AI Analyst</h2></div>
        <p style={subStyle}>Generate evidence-grounded insights from aggregated analytics and marketplace records. If Gemini is not configured, deterministic rules are used instead.</p>
        <button type="button" style={buttonStyle} onClick={() => void runAnalyst()}><Sparkles size={15}/> Analyse selected period</button>
        {analystMessage && <p role="status" style={subStyle}>{analystMessage}</p>}
        {analyst && <div style={{ marginTop: 14 }}>
          <span style={{ display: "inline-block", borderRadius: 999, background: "#fff1e5", color: "#F36F21", padding: "5px 9px", fontSize: 11, fontWeight: 800 }}>{analyst.analystMode.replace(/_/g, " ")}</span>
          <p style={{ lineHeight: 1.65, whiteSpace: "pre-wrap", fontSize: 14 }}>{analyst.aiSummary}</p>
          {analyst.insights.map(item => <article key={item.title} style={{ borderTop: "1px solid #eee", padding: "12px 0" }}><strong>{item.title}</strong><p style={subStyle}>{item.explanation}</p><p style={{ ...subStyle, color: "#F36F21" }}>Recommended: {item.recommendation}</p></article>)}
          <p style={subStyle}>Limitations: {analyst.limitations.join(" ")}</p>
        </div>}
      </section>
    </div>

    <section style={{ ...cardStyle, marginBottom: 18 }}>
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 12, flexWrap: "wrap" }}><div><h2 style={headingStyle}>Reporting calendar</h2><p style={subStyle}>Create a verified report snapshot for the selected period. Scheduled generation runs daily and rolls up weekly, monthly, quarterly and annually.</p></div><button type="button" style={buttonStyle} onClick={() => void generateReport()}><CalendarDays size={16}/> Generate report</button></div>
      {reportMessage && <p role="status" style={subStyle}>{reportMessage}</p>}
      <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit,minmax(145px,1fr))", gap: 10, margin: "18px 0" }}>
        {[["Daily","Every day"],["Weekly","Every Monday"],["Monthly","First day of month"],["Quarterly","Quarter start"],["Annual","January 1"]].map(item => <div key={item[0]} style={{ border: "1px solid #eee", borderRadius: 12, padding: 13 }}><CalendarDays size={17} color="#F36F21"/><strong style={{ display: "block", marginTop: 8 }}>{item[0]}</strong><span style={subStyle}>{item[1]}</span></div>)}
      </div>
      <h3 style={{ fontSize: 16, fontWeight: 800, margin: "20px 0 8px" }}>Recent report snapshots</h3>
      {reports.length ? <div style={{ overflowX: "auto" }}><table style={{ width: "100%", borderCollapse: "collapse", fontSize: 13 }}><thead><tr>{["Report","Period","Created","Status"].map(title => <th key={title} align="left" style={{ padding: "10px 8px", borderBottom: "1px solid #eee", color: "#666" }}>{title}</th>)}</tr></thead><tbody>{reports.map(report => <tr key={report.reportId}><td style={{ padding: "11px 8px", borderBottom: "1px solid #f0f0f0", fontWeight: 700 }}>{report.title}</td><td style={{ padding: "11px 8px", borderBottom: "1px solid #f0f0f0" }}>{report.period}</td><td style={{ padding: "11px 8px", borderBottom: "1px solid #f0f0f0" }}>{date(report.createdAt)}</td><td style={{ padding: "11px 8px", borderBottom: "1px solid #f0f0f0" }}>{report.status}</td></tr>)}</tbody></table></div> : <p style={subStyle}>No report snapshots saved for this date range yet.</p>}
      <p style={subStyle}>Scheduled snapshots are saved to the database. Email delivery is not enabled by this feature and must be configured separately.</p>
    </section>
    <section style={{ ...cardStyle, background: "#fff8f2", borderColor: "#ffe0c9" }}>
      <h2 style={{ ...headingStyle, fontSize: 17 }}>Privacy, accuracy &amp; data availability</h2>
      <p style={{ color: "#5c514a", lineHeight: 1.65, fontSize: 13, marginBottom: 0 }}>Optional visitor metrics include only events recorded after analytics consent. Page paths are stored without query strings or fragments, and random visitor/session identifiers are hashed before storage. Search Console requires valid OAuth credentials and a verified property. Marketplace totals are sourced separately from orders and the financial ledger. Missing data is shown as unavailable or zero recorded events, not proof that no activity occurred.</p>
    </section>
  </div></main>;
}
