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
          <div><span className="section-kicker">VENDOR CENTRE / PERFORMANCE</span><h1>Sales analytics</h1><p>Understand paid sales, product performance and monthly trends.</p></div>
          <span className="account-role"><BarChart3 size={15} /> Vendor account</span>
        </div>
        {data ? (
          <>
            <div className="form-grid">
              <section className="dashboard-card"><div className="card-heading"><TrendingUp /><div><h2>Gross sales</h2><p>Verified paid merchandise value</p></div></div><h2>{money(data.summary.grossSales)}</h2></section>
              <section className="dashboard-card"><div className="card-heading"><Package /><div><h2>Units sold</h2><p>Across your paid order lines</p></div></div><h2>{data.summary.unitsSold.toLocaleString("en-GH")}</h2></section>
              <section className="dashboard-card"><div className="card-heading"><ShoppingBag /><div><h2>Paid orders</h2><p>Orders containing your products</p></div></div><h2>{data.summary.paidOrders.toLocaleString("en-GH")}</h2></section>
            </div>
            <section className="dashboard-card">
              <h2>Monthly sales trend</h2>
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
              <h2>Top-performing products</h2>
              {data.topProducts.length ? <div className="table-responsive"><table className="data-table">
                <thead><tr><th>Product</th><th>Units sold</th><th>Paid orders</th><th>Gross sales</th></tr></thead>
                <tbody>{data.topProducts.map((item) => <tr key={item.productId}><td><strong>{item.productName}</strong></td><td>{item.unitsSold}</td><td>{item.orderCount}</td><td>{money(item.grossSales)}</td></tr>)}</tbody>
              </table></div> : <p className="muted">No paid product sales are available yet.</p>}
            </section>
            <p className="form-message" role="note">{data.note}</p>
          </>
        ) : <div className="dashboard-card" role="status">{message}</div>}
      </div>
    </main>
  );
}
