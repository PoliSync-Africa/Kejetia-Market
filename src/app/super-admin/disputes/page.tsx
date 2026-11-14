"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { ArrowLeft, RefreshCcw, ShieldCheck } from "lucide-react";

type Dispute = {
  _id: string;
  orderId?: string;
  reason?: string;
  description?: string;
  status: string;
  createdAt?: string;
  orderSummary?: { total?: number; currency?: string; paymentProvider?: string; paymentStatus?: string } | null;
  refundStatus?: string | null;
  refundReference?: string | null;
  refundAmount?: number | null;
  refundCurrency?: string | null;
  providerRefundId?: string | null;
};

function label(value?: string) {
  return String(value || "").replaceAll("_", " ").replace(/\b\w/g, (letter) => letter.toUpperCase());
}

export default function SuperAdminDisputesPage() {
  const [items, setItems] = useState<Dispute[]>([]);
  const [message, setMessage] = useState("Loading dispute queue…");
  const [busy, setBusy] = useState("");
  const [reasons, setReasons] = useState<Record<string, string>>({});

  const load = useCallback(async () => {
    setMessage("Loading dispute queue…");
    try {
      const response = await fetch("/api/super-admin/disputes", { cache: "no-store" });
      const data = await response.json().catch(() => ({}));
      if (!response.ok) { setMessage(data.error || "Unable to load disputes."); return; }
      setItems(Array.isArray(data.items) ? data.items : []);
      setMessage("");
    } catch {
      setMessage("Disputes could not be loaded. Check your connection and retry.");
    }
  }, []);

  useEffect(() => { void load(); }, [load]);

  async function retryRefund(item: Dispute) {
    const amount = typeof item.refundAmount === "number" && Number.isFinite(item.refundAmount)
      ? new Intl.NumberFormat("en-GH", { style: "currency", currency: "GHS" }).format(item.refundAmount)
      : "the full order total";
    const reason = window.prompt("Record why this refund is being initiated or reconciled (10–1,000 characters).");
    if (!reason || reason.trim().length < 10 || reason.trim().length > 1000) {
      setMessage("A reconciliation note between 10 and 1,000 characters is required.");
      return;
    }
    if (!window.confirm(`Check the existing Paystack refund reference or submit a full refund for ${amount} if one has not already been accepted? Do not continue if a separate refund was processed outside Kejetia.`)) return;
    setBusy(item._id);
    setMessage("");
    try {
      const response = await fetch("/api/super-admin/disputes/refund/retry", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ caseId: item._id, reason: reason.trim() })
      });
      const data = await response.json().catch(() => ({}));
      if (!response.ok) { setMessage(data.error || "Unable to reconcile the refund."); return; }
      setMessage(data.message || "Refund status checked and recorded.");
      await load();
    } catch {
      setMessage("Refund reconciliation could not be confirmed. Refresh the queue before trying again.");
    } finally {
      setBusy("");
    }
  }

  async function decide(item: Dispute, decision: "under_review" | "resolved_seller" | "resolved_buyer") {
    const reason = (reasons[item._id] || "").trim();
    if (reason.length < 10) { setMessage("Add a decision note of at least 10 characters before continuing."); return; }
    const amount = typeof item.orderSummary?.total === "number" && Number.isFinite(item.orderSummary.total)
      ? new Intl.NumberFormat("en-GH", { style: "currency", currency: item.orderSummary.currency === "GHS" ? "GHS" : "GHS" }).format(item.orderSummary.total)
      : "the full order total";
    const confirmation = decision === "resolved_buyer"
      ? `Resolve for the buyer and submit a full Paystack refund for ${amount}? Seller payouts will remain held. The refund is not complete until Paystack confirms it as processed.`
      : decision === "resolved_seller"
        ? "Resolve for the seller? Normal delivery and settlement checks will still apply."
        : "Mark this case under review and keep payout eligibility blocked.";
    if (!window.confirm(confirmation)) return;
    setBusy(item._id);
    setMessage("");
    try {
      const response = await fetch("/api/super-admin/disputes", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ caseId: item._id, decision, reason })
      });
      const data = await response.json().catch(() => ({}));
      if (!response.ok) { setMessage(data.error || "Unable to save dispute decision."); return; }
      setMessage(data.message || "Dispute decision saved.");
      await load();
    } catch {
      setMessage("The decision could not be confirmed. Refresh the queue before retrying.");
    } finally {
      setBusy("");
    }
  }

  return <main className="app-page"><div className="app-shell">
    <Link className="back-link" href="/super-admin"><ArrowLeft size={16} /> Super Admin dashboard</Link>
    <div className="page-title"><div><span className="section-kicker">PLATFORM CONTROL / BUYER PROTECTION</span><h1>Order disputes</h1><p>Review buyer cases, record a reasoned decision, and preserve payout holds until the dispute outcome is safe to act on.</p></div><span className="account-role"><ShieldCheck size={15} /> Privileged review</span></div>
    <div className="form-message" role="status">{message || (items.length + " case(s) in the review queue.")}</div>
    <div style={{ display: "flex", justifyContent: "flex-end", marginBottom: 14 }}><button className="button button-soft" type="button" onClick={() => void load()}><RefreshCcw size={15} /> Refresh queue</button></div>
    {items.length === 0 && !message ? <div className="empty-large"><h2>No open disputes</h2><p>New buyer cases will appear here for review.</p></div> :
      <div className="advertise-status-list">{items.map((item) => <article key={item._id} className="dashboard-card" style={{ marginBottom: 14 }}>
        <div className="card-heading"><ShieldCheck /><div><h2>Order {String(item.orderId || "").slice(-8).toUpperCase()}</h2><p>{label(item.reason)} · {label(item.status)}</p></div></div>
        <p style={{ whiteSpace: "pre-wrap", overflowWrap: "anywhere" }}>{item.description}</p>
        <small>Opened {item.createdAt ? new Date(item.createdAt).toLocaleString("en-GH") : "time unavailable"} · Case {item._id}</small>
        {item.status === "resolved_buyer" ? (
          <div role="status" style={{ marginTop: 14 }}>
            <p>This case is resolved for the buyer.</p>
            <p><strong>Refund status:</strong> {label(item.refundStatus || "missing")}{item.refundAmount != null ? ` · ${new Intl.NumberFormat("en-GH", { style: "currency", currency: "GHS" }).format(item.refundAmount)}` : ""}</p>
            {item.refundStatus === "processed" ? (
              <p>Paystack confirmed the refund as processed. The buyer&apos;s bank may take up to 10 business days to post the funds.</p>
            ) : item.refundStatus === "missing" ? (
              <p>This case predates automatic refund tracking and has no matching refund record. Manual refund and seller-reconciliation review is required; do not assume the buyer has been refunded.</p>
            ) : item.refundStatus === "failed" || item.refundStatus === "needs_attention" ? (
              <p>Paystack did not complete the refund automatically. Seller funds remain held; Super Admin reconciliation is required.</p>
            ) : (
              <p>The refund is awaiting final confirmation from Paystack. Seller funds remain held and the buyer must not be told the refund is complete yet.</p>
            )}
            {item.refundReference && <small>Refund reference: {item.refundReference}</small>}
            {["missing", "requested", "pending_confirmation"].includes(String(item.refundStatus)) && (
              <div style={{ marginTop: 12 }}>
                <button className="button button-primary" type="button" disabled={!!busy} onClick={() => void retryRefund(item)}>
                  {item.refundStatus === "missing" ? "Initiate legacy buyer refund" : "Check / retry refund safely"}
                </button>
              </div>
            )}
          </div>
        ) : <>
          <label style={{ display: "block", marginTop: 14 }}>Decision note (10–1,000 characters)
            <textarea value={reasons[item._id] || ""} onChange={(event) => setReasons((current) => ({ ...current, [item._id]: event.target.value.slice(0, 1000) }))} minLength={10} maxLength={1000} rows={3} placeholder="Record the evidence reviewed and the reason for this decision." />
          </label>
          <div className="advertise-review-actions" style={{ marginTop: 12, flexWrap: "wrap" }}>
            <button className="button button-soft" type="button" disabled={!!busy} onClick={() => void decide(item, "under_review")}>Keep under review</button>
            <button className="button button-primary" type="button" disabled={!!busy} onClick={() => void decide(item, "resolved_buyer")}>Resolve &amp; refund buyer</button>
            <button className="button button-soft" type="button" disabled={!!busy} onClick={() => void decide(item, "resolved_seller")}>Resolve for seller</button>
          </div>
        </>}
      </article>)}</div>}
  </div></main>;
}
