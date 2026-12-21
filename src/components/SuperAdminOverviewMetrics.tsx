"use client";

import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { Activity, BarChart3, CheckCircle2, Clock3, Coins, LockKeyhole, Package, RefreshCw, Scale, ShieldCheck, Store, Users } from "lucide-react";

type Overview = {
  currency: string;
  orders: { paid: number; pendingPayment: number; cancelled: number };
  catalogue: { activeProducts: number; pendingProducts: number };
  queues: { pendingSellers: number; activeDisputes: number; pendingAdvertisers: number };
  finance: { gross: number; historicalPlatformFees: number; sellerNet: number; heldPayouts: number; eligiblePayouts: number };
};

export default function SuperAdminOverviewMetrics() {
  const [data, setData] = useState<Overview | null>(null);
  const [message, setMessage] = useState("Loading verified marketplace totals…");
  const [loading, setLoading] = useState(true);
  const [stepUpRequired, setStepUpRequired] = useState(false);

  const refresh = useCallback(async () => {
    setLoading(true);
    setStepUpRequired(false);
    setMessage("Loading verified marketplace totals…");
    try {
      const response = await fetch("/api/super-admin/overview", { cache: "no-store", headers: { Accept: "application/json" } });
      const payload = await response.json();
      if (response.status === 403 && payload.code === "RECENT_MFA_REQUIRED") {
        setData(null);
        setStepUpRequired(true);
        setMessage("Your security verification has expired. Verify your identity to refresh these figures.");
        return;
      }
      if (!response.ok) throw new Error(payload.error || "Unable to load the executive overview.");
      setData(payload as Overview);
      setMessage("");
    } catch (error) {
      setData(null);
      setMessage(error instanceof Error ? error.message : "Unable to load the executive overview.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { void refresh(); }, [refresh]);

  const money = (value: number) => new Intl.NumberFormat("en-GH", { style: "currency", currency: data?.currency || "GHS", maximumFractionDigits: 2 }).format(value || 0);

  return (
    <section aria-labelledby="executive-overview-title" style={{ marginBottom: 28 }}>
      <div className="admin-dashboard-section-heading">
        <div><span className="admin-dashboard-eyebrow">LIVE OPERATIONAL SNAPSHOT</span><h2 id="executive-overview-title">Executive overview</h2><p>Aggregated marketplace counts and ledger totals. Refresh to retrieve the latest database values.</p></div>
        <button type="button" onClick={() => void refresh()} disabled={loading}><RefreshCw size={15} /> {loading ? "Refreshing…" : "Refresh overview"}</button>
      </div>
      {message && <div className="form-message" role="status">
        {message}
        {stepUpRequired && <p style={{ margin: "12px 0 0" }}>
          <Link href="/super-admin/step-up?next=%2Fsuper-admin" className="admin-dashboard-panel-link" style={{ display: "inline-flex", alignItems: "center", gap: 8 }}>
            <LockKeyhole size={16} /> Verify identity to continue
          </Link>
        </p>}
      </div>}
      {data && <>
        <div className="metric-grid" style={{ marginBottom: 14 }}>
          <div className="metric-card"><CheckCircle2 /><span>Paid / processing orders</span><strong>{data.orders.paid}</strong></div>
          <div className="metric-card"><Clock3 /><span>Awaiting payment</span><strong>{data.orders.pendingPayment}</strong></div>
          <div className="metric-card"><Package /><span>Active listings</span><strong>{data.catalogue.activeProducts}</strong></div>
          <div className="metric-card"><Package /><span>Pending product review</span><strong>{data.catalogue.pendingProducts}</strong></div>
          <div className="metric-card"><Store /><span>Pending seller applications</span><strong>{data.queues.pendingSellers}</strong></div>
          <div className="metric-card"><Scale /><span>Active disputes</span><strong>{data.queues.activeDisputes}</strong></div>
          <div className="metric-card"><Users /><span>Pending advertiser applications</span><strong>{data.queues.pendingAdvertisers}</strong></div>
          <div className="metric-card"><Coins /><span>Gross sales ledger</span><strong>{money(data.finance.gross)}</strong></div>
          <div className="metric-card"><BarChart3 /><span>Historical platform fees (legacy ledger)</span><strong>{money(data.finance.historicalPlatformFees)}</strong></div>
          <div className="metric-card"><ShieldCheck /><span>Payouts held / blocked</span><strong>{data.finance.heldPayouts}</strong></div>
          <div className="metric-card"><Activity /><span>Eligible for settlement</span><strong>{data.finance.eligiblePayouts}</strong></div>
        </div>
        <p className="admin-dashboard-footnote">Figures are aggregated from current database records. Gross sales and historical platform fees come from the internal financial ledger; historical fees are not charged on new marketplace sales. Payout eligibility does not mean funds have been transferred. Pending-payment and cancelled orders are shown separately from paid / processing orders.</p>
      </>}
    </section>
  );
}
