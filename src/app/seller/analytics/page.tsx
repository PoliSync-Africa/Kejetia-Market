"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { ArrowLeft, BarChart3, Package, ShoppingBag, TrendingUp } from "lucide-react";

type Analytics = {
  currency: string;
  period: { from: string; to: string };
  summary: { grossSales: number; unitsSold: number; paidOrders: number };
  topProducts: Array<{ productId: string; productName: string; unitsSold: number; grossSales: number; orderCount: number }>;
  monthly: Array<{ month: string; grossSales: number; unitsSold: number; orderCount: number }>;
  note: string;
  leads: {
    note: string;
    periods: Record<"7d" | "30d" | "90d", { views: number; callClicks: number; whatsappClicks: number; messageClicks: number; totalContactClicks: number }>;
    byProduct: Array<{ productId: string; productName: string; views: number; callClicks: number; whatsappClicks: number; messageClicks: number; totalContactClicks: number; contactRate: number }>;
    daily: Array<{ day: string; views: number; callClicks: number; whatsappClicks: number; messageClicks: number; totalContactClicks: number }>;
  };
};

const money = (value: number) => new Intl.NumberFormat("en-GH", {
  style: "currency", currency: "GHS", minimumFractionDigits: 2
}).format(Number.isFinite(value) ? value : 0);

export default function SellerAnalyticsPage() {
  const [data, setData] = useState<Analytics | null>(null);
  const [message, setMessage] = useState("Loading your sales analytics…");

  useEffect(() => {
    let active = true;
    async function load() {
      try {
        const response = await fetch("/api/seller/analytics", { cache: "no-store" });
        const result = await response.json().catch(() => ({}));
        if (!response.ok) throw new Error(result.error || "Unable to load sales analytics.");
        if (active) { setData(result as Analytics); setMessage(""); }
      } catch (error) {
        if (active) setMessage(error instanceof Error ? error.message : "Unable to load sales analytics.");
      }
    }
    void load();
    return () => { active = false; };
  }, []);

  return (
    <main className="app-page">
      <div className="app-shell">
        <Link href="/seller" className="back-link"><ArrowLeft size={16} /> Vendor Centre</Link>
        <div className="page-title">
          <div><span className="section-kicker">VENDOR CENTRE / PERFORMANCE</span><h1>Listing insights &amp; past paid orders</h1><p>See consented listing activity first, followed by historical paid-order reporting.</p></div>
          <span className="account-role"><BarChart3 size={15} /> Vendor account</span>
        </div>
        {data ? (
          <>
            <section className="dashboard-card" aria-labelledby="consented-listing-metrics">
              <div className="card-heading"><TrendingUp /><div><h2 id="consented-listing-metrics">Consented views &amp; contacts</h2><p>Listing views and customer contact actions over the last 30 days.</p></div></div>
              <div className="form-grid">
                <article className="loading-card"><small>Listing views</small><h3>{data.leads.periods["30d"].views.toLocaleString("en-GH")}</h3><small>Last 30 days</small></article>
                <article className="loading-card"><small>Call clicks</small><h3>{data.leads.periods["30d"].callClicks.toLocaleString("en-GH")}</h3><small>Calls initiated from listings</small></article>
                <article className="loading-card"><small>WhatsApp taps</small><h3>{data.leads.periods["30d"].whatsappClicks.toLocaleString("en-GH")}</h3><small>WhatsApp actions from listings</small></article>
                <article className="loading-card"><small>Message enquiries</small><h3>{data.leads.periods["30d"].messageClicks.toLocaleString("en-GH")}</h3><small>Listing-specific message actions</small></article>
              </div>
              <p className="form-message" role="note">{data.leads.note}</p>
            </section>
            <section className="dashboard-card">
              <h2>Lead totals by period</h2>
              <div className="table-responsive"><table className="data-table">
                <thead><tr><th>Period</th><th>Views</th><th>Calls</th><th>WhatsApp</th><th>Messages</th><th>Total contacts</th></tr></thead>
                <tbody>{(["7d", "30d", "90d"] as const).map((period) => {
                  const item = data.leads.periods[period];
                  return <tr key={period}><th scope="row">Last {period}</th><td>{item.views.toLocaleString("en-GH")}</td><td>{item.callClicks.toLocaleString("en-GH")}</td><td>{item.whatsappClicks.toLocaleString("en-GH")}</td><td>{item.messageClicks.toLocaleString("en-GH")}</td><td>{item.totalContactClicks.toLocaleString("en-GH")}</td></tr>;
                })}</tbody>
              </table></div>
            </section>
            <section className="dashboard-card">
              <h2>Listing performance</h2>
              <p>Listings with views but no contact actions may benefit from clearer photos, pricing or descriptions.</p>
              {data.leads.byProduct.length ? <div className="table-responsive"><table className="data-table">
                <thead><tr><th>Listing</th><th>Views</th><th>Calls</th><th>WhatsApp</th><th>Messages</th><th>Contact rate</th></tr></thead>
                <tbody>{data.leads.byProduct.map((item) => <tr key={item.productId}><td><strong>{item.productName}</strong>{item.views > 0 && item.totalContactClicks === 0 ? <small style={{ display: "block" }}>Views, no contacts yet</small> : null}</td><td>{item.views.toLocaleString("en-GH")}</td><td>{item.callClicks.toLocaleString("en-GH")}</td><td>{item.whatsappClicks.toLocaleString("en-GH")}</td><td>{item.messageClicks.toLocaleString("en-GH")}</td><td>{new Intl.NumberFormat("en-GH", { style: "percent", maximumFractionDigits: 1 }).format(item.contactRate)}</td></tr>)}</tbody>
              </table></div> : <p className="muted">No consented listing activity is available yet.</p>}
            </section>
            <section className="dashboard-card">
              <h2>Daily listing activity</h2>
              <p>Most recent 30 days · UTC calendar days.</p>
              <div className="table-responsive"><table className="data-table">
                <thead><tr><th>Day</th><th>Views</th><th>Calls</th><th>WhatsApp</th><th>Messages</th></tr></thead>
                <tbody>{data.leads.daily.slice(-30).map((item) => <tr key={item.day}><th scope="row">{new Date(item.day + "T00:00:00Z").toLocaleDateString("en-GH", { day: "numeric", month: "short", timeZone: "UTC" })}</th><td>{item.views}</td><td>{item.callClicks}</td><td>{item.whatsappClicks}</td><td>{item.messageClicks}</td></tr>)}</tbody>
              </table></div>
            </section>
            <section className="form-stack" aria-labelledby="past-paid-orders-heading">
              <div className="card-heading"><ShoppingBag /><div><h2 id="past-paid-orders-heading">Past paid orders</h2><p>Legacy reporting based only on verified paid orders. Ordinary open-marketplace sales are arranged and paid directly between customers and vendors.</p></div></div>
            <div className="form-grid">
              <section className="dashboard-card"><div className="card-heading"><TrendingUp /><div><h2>Gross sales</h2><p>Verified paid merchandise value</p></div></div><h2>{money(data.summary.grossSales)}</h2></section>
              <section className="dashboard-card"><div className="card-heading"><Package /><div><h2>Units sold</h2><p>Across your paid order lines</p></div></div><h2>{data.summary.unitsSold.toLocaleString("en-GH")}</h2></section>
              <section className="dashboard-card"><div className="card-heading"><ShoppingBag /><div><h2>Paid orders</h2><p>Orders containing your products</p></div></div><h2>{data.summary.paidOrders.toLocaleString("en-GH")}</h2></section>
            </div>
            <section className="dashboard-card">
              <h2>Past paid orders: monthly sales trend</h2>
              <p>Gross merchandise sales · GHS</p>
              {data.monthly.length ? <div className="form-stack">
                {data.monthly.map((month) => {
                  const max = Math.max(1, ...data.monthly.map((item) => item.grossSales));
                  const width = Math.max(1, month.grossSales / max * 100);
                  return <div key={month.month}>
                    <div className="row-between"><strong>{new Date(month.month + "-01T00:00:00Z").toLocaleDateString("en-GH", { month: "long", year: "numeric", timeZone: "UTC" })}</strong><span>{money(month.grossSales)} · {month.orderCount} orders</span></div>
                    <div className="progress-track" role="img" aria-label={`${month.month}: ${money(month.grossSales)} gross sales`}><div className="progress-fill" style={{ width: `${width}%` }} /></div>
                  </div>;
                })}
              </div> : <p className="muted">No verified paid sales recorded in this period.</p>}
            </section>
            <section className="dashboard-card">
              <h2>Products in past paid orders</h2>
              {data.topProducts.length ? <div className="table-responsive"><table className="data-table">
                <thead><tr><th>Product</th><th>Units sold</th><th>Paid orders</th><th>Gross sales</th></tr></thead>
                <tbody>{data.topProducts.map((item) => <tr key={item.productId}><td><strong>{item.productName}</strong></td><td>{item.unitsSold}</td><td>{item.orderCount}</td><td>{money(item.grossSales)}</td></tr>)}</tbody>
              </table></div> : <p className="muted">No paid product sales are available yet.</p>}
            </section>
            <p className="form-message" role="note">{data.note}</p>
            </section>
          </>
        ) : <div className="dashboard-card" role="status">{message}</div>}
      </div>
    </main>
  );
}
