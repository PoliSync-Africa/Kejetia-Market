"use client";

import AdminWorkspaceBrand from "@/components/AdminWorkspaceBrand";

import { useEffect, useState } from "react";
import Link from "next/link";
import { ArrowLeft, BarChart3, Coins, ReceiptText, ShieldCheck } from "lucide-react";

type FinanceOverview = {
  currency: string;
  orders: { paid: number; pendingPayment: number; cancelled: number };
  ledger: { gross: number; platformFee: number; sellerNet: number };
  commissionBps: number;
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

  return (
    <main className="app-page">
      <div className="app-shell">
        <AdminWorkspaceBrand />
        <Link href="/account" className="back-link"><ArrowLeft size={16} /> Account</Link>
        <div className="page-title">
          <div>
            <span className="section-kicker">SUPER ADMIN / FINANCE</span>
            <h1>Marketplace finance</h1>
            <p>Read-only financial overview based on verified paid orders and the internal ledger. Kejetia Market charges a fixed 5% platform fee on each successful purchase.</p>
          </div>
        </div>
        {data ? (
          <div className="metric-grid">
            <div className="metric-card"><ReceiptText /><span>Paid orders</span><strong>{data.orders.paid}</strong></div>
            <div className="metric-card"><Coins /><span>Gross processed</span><strong>{money(data.ledger.gross)}</strong></div>
            <div className="metric-card"><BarChart3 /><span>Platform fees</span><strong>{money(data.ledger.platformFee)}</strong></div>
            <div className="metric-card"><ShieldCheck /><span>Seller net</span><strong>{money(data.ledger.sellerNet)}</strong></div>
          </div>
        ) : <div className="form-message" role="status">{message}{message.toLowerCase().includes("recent mfa") && <> <Link href="/super-admin/step-up">Verify again</Link></>}</div>}
      </div>
    </main>
  );
}
