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
  orderTotal?: number | null;
  currency?: string;
  paymentProvider?: string;
  refundStatus?: string | null;
  refundAmountGhs?: number;
  refundReference?: string | null;
  refundedAmountGhs?: number;
};

function label(value?: string) {
  return String(value || "").replaceAll("_", " ").replace(/\b\w/g, (letter) => letter.toUpperCase());
}

export default function SuperAdminDisputesPage() {
  const [items, setItems] = useState<Dispute[]>([]);
  const [message, setMessage] = useState("Loading dispute queue…");
  const [busy, setBusy] = useState("");
  const [reasons, setReasons] = useState<Record<string, string>>({});
  const [refundAmounts, setRefundAmounts] = useState<Record<string, string>>({});
  const [refundReasons, setRefundReasons] = useState<Record<string, string>>({});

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

  async function decide(item: Dispute, decision: "under_review" | "resolved_seller" | "resolved_buyer") {
    const reason = (reasons[item._id] || "").trim();
    if (reason.length < 10) { setMessage("Add a decision note of at least 10 characters before continuing."); return; }
    const confirmation = decision === "resolved_buyer"
      ? "Resolve for the buyer? Seller funds will remain held pending a separately authorized refund."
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

  async function initiateRefund(item: Dispute) {
    const amountGhs = Number(refundAmounts[item._id] ?? item.refundAmountGhs ?? "");
    const reason = (refundReasons[item._id] || "").trim();
    if (!Number.isFinite(amountGhs) || amountGhs <= 0) {
      setMessage("Enter the approved refund amount in GHS.");
      return;
    }
    if (typeof item.orderTotal === "number" && amountGhs > item.orderTotal) {
      setMessage("The refund cannot exceed the original order total.");
      return;
    }
    if (reason.length < 10) {
      setMessage("Record the approved refund basis in at least 10 characters.");
      return;
    }
    if (!window.confirm(`Authorize a GHS ${amountGhs.toFixed(2)} refund for case ${item._id}? This sends a refund request to Paystack; the customer's bank may still need time to process it.`)) return;

    setBusy(item._id);
    setMessage("");
    try {
      const response = await fetch("/api/super-admin/disputes/refund", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ caseId: item._id, amountGhs, reason }),
      });
      const data = await response.json().catch(() => ({}));
      if (!response.ok && response.status !== 202) {
        setMessage(data.error || data.message || "Unable to initiate the refund.");
        return;
      }
      setRefundAmounts((current) => ({ ...current, [item._id]: amountGhs.toFixed(2) }));
      setMessage(data.message || "Refund status updated.");
      await load();
    } catch {
      setMessage("Refund status could not be confirmed. Refresh this case before retrying; use the same amount and case.");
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
          <div style={{ marginTop: 14 }}>
            <p role="status">This case is resolved for the buyer. Seller funds remain held while the refund is processed; a queued refund is not the same as a completed refund.</p>
            {item.refundStatus ? (
              <p>Refund status: <strong>{label(item.refundStatus)}</strong>
                {typeof item.refundAmountGhs === "number" && item.refundAmountGhs > 0 ? ` · GHS ${item.refundAmountGhs.toFixed(2)}` : ""}
                {item.refundedAmountGhs ? ` · Processed for this order: GHS ${item.refundedAmountGhs.toFixed(2)}` : ""}
              </p>
            ) : null}
            {item.paymentProvider === "paystack" && typeof item.orderTotal === "number" && item.orderTotal > 0 &&
              !["pending", "processing", "processed", "needs_attention", "failed", "reversed"].includes(String(item.refundStatus || "")) ? (
              <>
                <label style={{ display: "block", marginTop: 12 }}>Approved refund amount (GHS, maximum {item.orderTotal.toFixed(2)})
                  <input
                    type="number"
                    min="0.01"
                    max={item.orderTotal}
                    step="0.01"
                    value={refundAmounts[item._id] ?? (item.refundAmountGhs ? item.refundAmountGhs.toFixed(2) : "")}
                    onChange={(event) => setRefundAmounts((current) => ({ ...current, [item._id]: event.target.value }))}
                    inputMode="decimal"
                    autoComplete="off"
                  />
                </label>
                <label style={{ display: "block", marginTop: 12 }}>Refund authorization reason (10–1,000 characters)
                  <textarea
                    value={refundReasons[item._id] || ""}
                    onChange={(event) => setRefundReasons((current) => ({ ...current, [item._id]: event.target.value.slice(0, 1000) }))}
                    minLength={10}
                    maxLength={1000}
                    rows={2}
                    placeholder="Record the approved refund amount and evidence-based reason."
                  />
                </label>
                <div className="advertise-review-actions" style={{ marginTop: 12 }}>
                  <button className="button button-primary" type="button" disabled={!!busy} onClick={() => void initiateRefund(item)}>
                    {busy === item._id ? "Checking Paystack…" : item.refundStatus === "provider_outcome_unknown" ? "Retry / reconcile refund" : "Initiate Paystack refund"}
                  </button>
                </div>
              </>
            ) : item.paymentProvider !== "paystack" ? (
              <p>Automatic refunds are available only for verified Paystack transactions. Send this case to finance for manual review.</p>
            ) : item.refundStatus === "needs_attention" ? (
              <p>Paystack needs additional action. Review the refund in Paystack before updating this case.</p>
            ) : item.refundStatus === "failed" || item.refundStatus === "reversed" ? (
              <p>The provider returned a terminal refund status. Do not create another refund until finance has reconciled the provider record.</p>
            ) : null}
          </div>
        ) : <>
          <label style={{ display: "block", marginTop: 14 }}>Decision note (10–1,000 characters)
            <textarea value={reasons[item._id] || ""} onChange={(event) => setReasons((current) => ({ ...current, [item._id]: event.target.value.slice(0, 1000) }))} minLength={10} maxLength={1000} rows={3} placeholder="Record the evidence reviewed and the reason for this decision." />
          </label>
          <div className="advertise-review-actions" style={{ marginTop: 12, flexWrap: "wrap" }}>
            <button className="button button-soft" type="button" disabled={!!busy} onClick={() => void decide(item, "under_review")}>Keep under review</button>
            <button className="button button-primary" type="button" disabled={!!busy} onClick={() => void decide(item, "resolved_buyer")}>Resolve for buyer · keep funds held</button>
            <button className="button button-soft" type="button" disabled={!!busy} onClick={() => void decide(item, "resolved_seller")}>Resolve for seller</button>
          </div>
        </>}
      </article>)}</div>}
  </div></main>;
}
