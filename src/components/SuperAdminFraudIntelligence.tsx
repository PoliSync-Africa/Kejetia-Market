"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { Activity, AlertOctagon, AlertTriangle, ArrowUpRight, CheckCircle2, RefreshCw, ShieldAlert, ShieldCheck } from "lucide-react";

type RiskSignal = {
  id: string; orderId: string; buyerRef: string; status: string; paymentStatus: string;
  amountGhs: number | null; createdAt: string | null; riskScore: number;
  riskLevel: "high" | "medium"; signals: string[];
};
type FraudPayload = {
  generatedAt: string; windowDays: number; scannedOrders: number; truncated: boolean;
  summary: { flaggedOrders: number; highRisk: number; mediumRisk: number; failedPaymentOrders: number; activeDisputes: number; highValueOrders: number; payoutHolds: number; repeatedOrderSignals: number; duplicateContactValues: number };
  signals: RiskSignal[]; limitations: string[];
};

export default function SuperAdminFraudIntelligence() {
  const [data, setData] = useState<FraudPayload | null>(null);
  const [message, setMessage] = useState("Loading fraud risk signals…");
  const [busy, setBusy] = useState(false);
  const [filter, setFilter] = useState<"all" | "high" | "medium">("all");
  const [query, setQuery] = useState("");

  const load = useCallback(async () => {
    setBusy(true);
    try {
      const response = await fetch("/api/super-admin/fraud-intelligence", { cache: "no-store", headers: { Accept: "application/json" } });
      const payload = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(payload.error || "Unable to load fraud intelligence. Verify your Super Admin session with recent MFA and retry.");
      setData(payload as FraudPayload);
      setMessage("");
    } catch (error) {
      setData(null);
      setMessage(error instanceof Error ? error.message : "Unable to load fraud intelligence.");
    } finally { setBusy(false); }
  }, []);

  useEffect(() => { void load(); }, [load]);

  const count = (value: number) => new Intl.NumberFormat("en-GH").format(value);
  const money = (value: number | null) => value === null ? "—" : new Intl.NumberFormat("en-GH", { style: "currency", currency: "GHS", maximumFractionDigits: 2 }).format(value);
  const date = (value: string | null) => value ? new Date(value).toLocaleString("en-GB", { dateStyle: "medium", timeStyle: "short" }) : "—";
  const visible = (data?.signals || []).filter(item => (filter === "all" || item.riskLevel === filter) && (query.trim() === "" || [item.orderId, item.buyerRef, item.status, item.paymentStatus, ...item.signals].join(" ").toLowerCase().includes(query.trim().toLowerCase())));

  return <div style={{ paddingTop: 16, paddingBottom: 48 }}>
    <header style={{ background: "linear-gradient(125deg,#171717 0%,#302018 58%,#7f1d1d 100%)", borderRadius: 22, padding: "clamp(22px,4vw,36px)", color: "#fff", marginBottom: 22, boxShadow: "0 16px 40px rgba(0,0,0,.12)" }}>
      <div style={{ display: "flex", alignItems: "center", gap: 10, marginBottom: 12, color: "#fed7aa", fontSize: 12, fontWeight: 800, letterSpacing: ".12em" }}><ShieldAlert size={17} /> SUPER ADMIN / RISK & TRUST</div>
      <h1 style={{ fontSize: "clamp(27px,4vw,38px)", lineHeight: 1.1, margin: "0 0 12px" }}>Fraud Detection Intelligence</h1>
      <p style={{ maxWidth: 760, lineHeight: 1.7, margin: "0 0 18px", color: "#f5e9e3" }}>Rules-based risk triage for suspicious order, payment and dispute patterns. Review evidence before taking action; risk scores are signals, not proof of fraud.</p>
      <div style={{ display: "flex", gap: 12, flexWrap: "wrap", alignItems: "center" }}>
        <span style={{ display: "inline-flex", alignItems: "center", gap: 7, border: "1px solid #ffffff38", borderRadius: 999, padding: "7px 11px", fontSize: 12 }}><ShieldCheck size={14} /> Super Admin only · recent MFA required for data</span>
        <button type="button" onClick={() => void load()} disabled={busy} style={{ display: "inline-flex", alignItems: "center", gap: 8, border: 0, borderRadius: 10, padding: "10px 14px", background: "#fff", color: "#292018", fontWeight: 750, cursor: busy ? "wait" : "pointer", opacity: busy ? .7 : 1 }}><RefreshCw size={15} /> {busy ? "Refreshing…" : "Refresh signals"}</button>
      </div>
    </header>

    {message && <div className="form-message" role="status" style={{ marginBottom: 18 }}>{message}</div>}
    {data && <>
      <div className="admin-dashboard-security-note" style={{ marginBottom: 20 }}>
        <span className="admin-dashboard-security-icon"><Activity size={19} /></span>
        <div><strong>Read-only risk monitoring</strong><p>Scanning up to {count(data.scannedOrders)} orders created in the last {data.windowDays} days. Last refreshed {date(data.generatedAt)}. No accounts, orders or payouts are automatically changed.</p></div>
      </div>
      {data.truncated && <div className="form-message" role="status" style={{ marginBottom: 18 }}>The scan reached its order limit. This report may not include every order in the time window.</div>}
      <section className="metric-grid" aria-label="Fraud risk summary" style={{ marginBottom: 22 }}>
        <div className="metric-card"><AlertTriangle /><span>Flagged orders</span><strong>{count(data.summary.flaggedOrders)}</strong><small>Require human review</small></div>
        <div className="metric-card"><AlertOctagon /><span>High-risk signals</span><strong>{count(data.summary.highRisk)}</strong><small>Score 60–100</small></div>
        <div className="metric-card"><Activity /><span>Payment failures</span><strong>{count(data.summary.failedPaymentOrders)}</strong><small>Failed, declined or cancelled</small></div>
        <div className="metric-card"><ShieldAlert /><span>Active disputes</span><strong>{count(data.summary.activeDisputes)}</strong><small>Open or under review</small></div>
      </section>
      <section style={{ background: "var(--card, #fff)", border: "1px solid var(--border, #e5e7eb)", borderRadius: 16, padding: 18, marginBottom: 20 }}>
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 12, flexWrap: "wrap", marginBottom: 14 }}>
          <div><h2 style={{ margin: 0, fontSize: 21 }}>Risk signal queue</h2><p style={{ margin: "6px 0 0", color: "var(--muted, #6b7280)", fontSize: 13 }}>Up to 100 highest-scoring orders, sorted by score and recency.</p></div>
          <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
            <select aria-label="Risk level filter" value={filter} onChange={event => setFilter(event.target.value as typeof filter)} style={{ border: "1px solid #d1d5db", borderRadius: 9, padding: "9px 10px", background: "white", color: "#111827" }}>
              <option value="all">All risk levels</option><option value="high">High risk</option><option value="medium">Medium risk</option>
            </select>
            <input aria-label="Search risk signals" value={query} onChange={event => setQuery(event.target.value)} placeholder="Search signal or reference" style={{ border: "1px solid #d1d5db", borderRadius: 9, padding: "9px 10px", minWidth: 220, maxWidth: "100%" }} />
          </div>
        </div>
        {visible.length === 0 ? <div style={{ padding: "26px 8px", textAlign: "center", color: "var(--muted, #6b7280)" }}><CheckCircle2 size={24} style={{ margin: "0 auto 8px" }} /><p style={{ margin: 0 }}>{data.signals.length ? "No signals match these filters." : "No orders met the current risk rules in the scanned window."}</p></div> :
          <div style={{ overflowX: "auto" }}><table style={{ width: "100%", borderCollapse: "collapse", minWidth: 760, fontSize: 13 }}>
            <thead><tr style={{ textAlign: "left", borderBottom: "1px solid #e5e7eb" }}>{["Risk", "Order / buyer reference", "Order status", "Payment", "Amount", "Signals", "Created"].map(label => <th key={label} style={{ padding: "11px 10px", whiteSpace: "nowrap" }}>{label}</th>)}</tr></thead>
            <tbody>{visible.map(item => <tr key={item.id} style={{ borderBottom: "1px solid #f0f0f0", verticalAlign: "top" }}>
              <td style={{ padding: "13px 10px" }}><span style={{ display: "inline-flex", alignItems: "center", gap: 5, borderRadius: 999, padding: "5px 8px", color: item.riskLevel === "high" ? "#991b1b" : "#92400e", background: item.riskLevel === "high" ? "#fee2e2" : "#fef3c7", fontWeight: 800, whiteSpace: "nowrap" }}>{item.riskLevel.toUpperCase()} · {item.riskScore}</span></td>
              <td style={{ padding: "13px 10px", whiteSpace: "nowrap" }}><strong>{item.orderId}</strong><div style={{ color: "#6b7280", marginTop: 4 }}>Buyer {item.buyerRef}</div><Link href="/admin/orders" className="admin-dashboard-panel-link" style={{ marginTop: 5 }}>Open orders <ArrowUpRight size={13} /></Link></td>
              <td style={{ padding: "13px 10px" }}>{item.status.replaceAll("_", " ")}</td>
              <td style={{ padding: "13px 10px" }}>{item.paymentStatus.replaceAll("_", " ")}</td>
              <td style={{ padding: "13px 10px", whiteSpace: "nowrap" }}>{money(item.amountGhs)}</td>
              <td style={{ padding: "13px 10px", minWidth: 230 }}><ul style={{ margin: 0, paddingLeft: 17 }}>{item.signals.map(signal => <li key={signal} style={{ marginBottom: 4 }}>{signal}</li>)}</ul></td>
              <td style={{ padding: "13px 10px", whiteSpace: "nowrap" }}>{date(item.createdAt)}</td>
            </tr>)}</tbody>
          </table></div>}
      </section>
      <section style={{ border: "1px solid #fed7aa", background: "#fff7ed", color: "#7c2d12", borderRadius: 14, padding: 18, marginBottom: 16 }}>
        <h2 style={{ margin: "0 0 8px", fontSize: 17 }}>Additional monitored indicators</h2>
        <p style={{ margin: 0, lineHeight: 1.8 }}>High-value orders: <strong>{count(data.summary.highValueOrders)}</strong> · Payout holds: <strong>{count(data.summary.payoutHolds)}</strong> · Rapid-order patterns: <strong>{count(data.summary.repeatedOrderSignals)}</strong> · Repeated contact values: <strong>{count(data.summary.duplicateContactValues)}</strong>.</p>
      </section>
      <section style={{ border: "1px solid #e5e7eb", borderRadius: 14, padding: 18 }}>
        <h2 style={{ margin: "0 0 10px", fontSize: 17 }}>Detection and review safeguards</h2>
        <ul style={{ margin: 0, paddingLeft: 20, lineHeight: 1.8 }}>{data.limitations.map(item => <li key={item}>{item}</li>)}</ul>
      </section>
    </>}
  </div>;
}
