"use client";

import AdminWorkspaceBrand from "@/components/AdminWorkspaceBrand";

import { useEffect, useState } from "react";
import Link from "next/link";
import { ArrowLeft, BarChart3, Coins, ReceiptText, ShieldCheck } from "lucide-react";

type FinanceOverview = {
  currency: string;
  orders: { paid: number; pendingPayment: number; cancelled: number };
  ledger: { gross: number; platformFee: number; sellerNet: number };
  subscriptions: { revenueGhs: number; paidPayments: number };
  payoutRecords: number;
  payouts: { status: string; count: number; gross: number; platformFee: number; sellerNet: number; paidAmount: number }[];
};

export default function FinancePage() {
  const [data, setData] = useState<FinanceOverview | null>(null);
  const [message, setMessage] = useState("Loading…");

  useEffect(() => {
    fetch("/api/admin/finance/overview", { cache: "no-store" })
      .then(async (response) => {
        const payload = await response.json();
        if (!response.ok) throw new Error(payload.error || "Access denied.");
        setData(payload as FinanceOverview);
        setMessage("");
      })
      .catch((error: unknown) => {
        setMessage(error instanceof Error ? error.message : "Unable to load finance overview.");
      });
  }, []);

  const money = (value: number) =>
    new Intl.NumberFormat("en-GH", { style: "currency", currency: data?.currency || "GHS" }).format(value || 0);
  const payoutCount = (statuses: string[]) => data?.payouts.filter((payout) => statuses.includes(payout.status)).reduce((sum, payout) => sum + payout.count, 0) || 0;

  return (
    <main className="app-page">
      <div className="app-shell">
        <AdminWorkspaceBrand />
        <Link href="/account" className="back-link"><ArrowLeft size={16} /> Account</Link>
        <div className="page-title">
          <div>
            <span className="section-kicker">SUPER ADMIN / FINANCE</span>
            <h1>Vendor subscriptions & platform revenue</h1>
            <p>Read-only financial overview for verified vendor subscriptions and retained historical order/ledger records. New vendor revenue is subscription-based; Kejetia does not collect payment for new buyer-to-vendor marketplace sales.</p>
          </div>
        </div>
        {data ? (
          <div className="metric-grid">
            <div className="metric-card"><ReceiptText /><span>Paid orders</span><strong>{data.orders.paid}</strong></div>
            <div className="metric-card"><Coins /><span>Gross processed</span><strong>{money(data.ledger.gross)}</strong></div>
            <div className="metric-card"><BarChart3 /><span>Platform allocation</span><strong>{money(data.ledger.platformFee)}</strong></div>
            <div className="metric-card"><ShieldCheck /><span>Seller net</span><strong>{money(data.ledger.sellerNet)}</strong></div>
            <div className="metric-card"><Coins /><span>Subscription revenue</span><strong>{money(data.subscriptions.revenueGhs)}</strong><small>{data.subscriptions.paidPayments} verified payment(s)</small></div>
          </div>
        ) : <div className="form-message">{message}</div>}
        {data && <section style={{ marginTop: 28 }} aria-labelledby="payout-oversight-title">
          <div className="page-title"><div><span className="section-kicker">FINANCIAL CONTROLS</span><h2 id="payout-oversight-title">Seller payout oversight</h2><p>Read-only accounting status. Eligibility is not a transfer; this panel never releases funds.</p></div></div>
          <div className="metric-grid" style={{ marginBottom: 18 }}>
            <div className="metric-card"><ShieldCheck /><span>Held / blocked / disputed</span><strong>{payoutCount(data.payouts.filter((payout) => payout.status.startsWith("held") || payout.status === "blocked" || payout.status === "disputed").map((payout) => payout.status))}</strong></div>
            <div className="metric-card"><ReceiptText /><span>Eligible for settlement</span><strong>{payoutCount(["eligible", "eligible_pending_settlement"])}</strong></div>
            <div className="metric-card"><Coins /><span>Processing</span><strong>{payoutCount(["processing"])}</strong></div>
            <div className="metric-card"><BarChart3 /><span>Paid / released / transferred</span><strong>{payoutCount(["paid", "released", "transferred"])}</strong></div>
          </div>
          <div className="dashboard-card" style={{ overflowX: "auto" }}>
            <h3>Payout status breakdown</h3>
            <p>{data.payoutRecords} payout accounting record(s) across all recorded statuses.</p>
            <table style={{ width: "100%", borderCollapse: "collapse", minWidth: 700 }}><thead><tr>{["Status", "Records", "Gross", "Platform allocation", "Seller net", "Paid amount recorded"].map((label) => <th scope="col" key={label} style={{ textAlign: "left", padding: 10 }}>{label}</th>)}</tr></thead><tbody>{data.payouts.map((payout) => <tr key={payout.status} style={{ borderTop: "1px solid var(--border,#ddd)" }}><td style={{ padding: 10 }}>{payout.status.replaceAll("_", " ")}</td><td style={{ padding: 10 }}>{payout.count}</td><td style={{ padding: 10 }}>{money(payout.gross)}</td><td style={{ padding: 10 }}>{money(payout.platformFee)}</td><td style={{ padding: 10 }}>{money(payout.sellerNet)}</td><td style={{ padding: 10 }}>{money(payout.paidAmount)}</td></tr>)}</tbody></table>
            {data.payouts.length === 0 && <p>No seller payout accounting records are currently recorded.</p>}
          </div>
        </section>}
      </div>
    </main>
  );
}
