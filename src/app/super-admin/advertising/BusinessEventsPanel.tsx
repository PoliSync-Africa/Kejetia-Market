"use client";

import { useEffect, useState } from "react";
import { BarChart3 } from "lucide-react";

type EventRow = { event: string; last7Days: number; last30Days: number; amountGhs: number | null; breakdown: Array<{ label: string; count: number }> };
type Summary = { events: EventRow[]; promotionViews: { last7Days: number; last30Days: number; clicksLast7Days: number; clicksLast30Days: number; basis: string } };

const labels: Record<string, string> = {
  promotion_submission: "Promotions sent for review",
  payment_confirmation: "Payments confirmed",
  complaint_submission: "Complaints sent"
};
const readable = (value: string) => value.replaceAll("_", " ");

/** Counts of promotions sent, payments confirmed, complaints sent and promotion views. Counting starts when this release goes live. */
export default function BusinessEventsPanel() {
  const [summary, setSummary] = useState<Summary | null>(null);
  const [state, setState] = useState<"loading" | "ready" | "error">("loading");

  useEffect(() => {
    let cancelled = false;
    fetch("/api/super-admin/analytics/business-events", { cache: "no-store" })
      .then(async response => {
        const payload = await response.json().catch(() => null);
        if (cancelled) return;
        if (!response.ok || !payload || !Array.isArray(payload.events)) { setState("error"); return; }
        setSummary(payload);
        setState("ready");
      })
      .catch(() => { if (!cancelled) setState("error"); });
    return () => { cancelled = true; };
  }, []);

  return <section className="dashboard-card" style={{ marginBottom: 22 }} aria-label="Promotion, payment and complaint tracking">
    <div className="card-heading"><BarChart3 /><div><h2>Tracking</h2><p>Promotions sent, payments confirmed, complaints sent and promotion views. Last 7 days, with the last 30 days beneath. Counting starts from this release; earlier activity is not included.</p></div></div>
    {state === "loading" && <div className="loading-card" role="status">Loading tracking…</div>}
    {state === "error" && <div className="loading-card" role="alert">Tracking could not be loaded. Reload the page to try again.</div>}
    {state === "ready" && summary && <div className="kj-business-events">
      {summary.events.map(row => <article key={row.event}>
        <small>{labels[row.event] || readable(row.event)}</small>
        <strong>{row.last7Days}</strong>
        <small>{row.last30Days} in 30 days{row.amountGhs !== null && row.amountGhs > 0 ? ` · GH₵${row.amountGhs.toFixed(2)}` : ""}</small>
        {row.breakdown.slice(0, 4).map(item => <small key={item.label}>{readable(item.label)}: {item.count}</small>)}
      </article>)}
      <article>
        <small>Promotion views</small>
        <strong>{summary.promotionViews.last7Days}</strong>
        <small>{summary.promotionViews.last30Days} in 30 days</small>
        <small>Taps: {summary.promotionViews.clicksLast7Days} in 7 days · {summary.promotionViews.clicksLast30Days} in 30 days</small>
        <small>{summary.promotionViews.basis}</small>
      </article>
    </div>}
  </section>;
}
