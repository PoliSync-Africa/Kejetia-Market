"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { ArrowLeft, RefreshCcw, ShieldCheck } from "lucide-react";

type Refund = {
  id: string;
  reference: string;
  amount: number;
  currency: string;
  status: string;
  providerStatus?: string | null;
  createdAt?: string;
};

type Dispute = {
  _id: string;
  orderId?: string;
  reason?: string;
  description?: string;
  status: string;
  createdAt?: string;
  refunds?: Refund[];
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
  const [refundKeys, setRefundKeys] = useState<Record<string, string>>({});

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

  async function reconcileRefund(refund: Refund) {
    if (!window.confirm(`Check Paystack's current status for refund ${refund.reference}? This will not initiate a new refund.`)) return;
    setBusy(refund.id);
    setMessage("Checking Paystack refund status…");
    try {
      const response = await fetch("/api/super-admin/refunds/reconcile", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ refundId: refund.id })
      });
      const data = await response.json().catch(() => ({}));
      setMessage(response.ok
        ? (data.message || "Refund status reconciled.")
        : (data.error || "Refund status could not be reconciled."));
      await load();
    } catch {
      setMessage("Paystack status could not be confirmed. The refund was not re-submitted; refresh and retry reconciliation later.");
    } finally {
      setBusy("");
    }
  }

  async function initiateRefund(item: Dispute) {
    const amount = Number(refundAmounts[item._id]);
    const reason = (refundReasons[item._id] || "").trim();
    if (!item.orderId) { setMessage("This dispute is missing its order reference. Refresh and review the case."); return; }
    if (!Number.isFinite(amount) || amount <= 0 || Math.round(amount * 100) !== amount * 100) {
      setMessage("Enter a positive refund amount with no more than two decimal places.");
      return;
    }
    if (reason.length < 10 || reason.length > 1000) {
      setMessage("Enter a refund reason of 10–1,000 characters.");
      return;
    }
    if (!window.confirm(`Initiate a Paystack refund of GHS ${amount.toFixed(2)}? This cannot be assumed complete until Paystack confirms it as processed.`)) return;
    const key = refundKeys[item._id] || `refund_${crypto.randomUUID().replaceAll("-", "")}`;
    setRefundKeys((current) => ({ ...current, [item._id]: key }));
    setBusy(item._id);
    setMessage("Submitting refund request…");
    try {
      const response = await fetch("/api/super-admin/refunds", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ caseId: item._id, orderId: item.orderId, amount, reason, idempotencyKey: key })
      });
      const data = await response.json().catch(() => ({}));
      if (response.ok) {
        setMessage(data.message || "Refund request recorded. Check its provider status below.");
        await load();
      } else {
        setMessage(data.error || "Refund request could not be completed.");
        await load();
      }
    } catch {
      // Retain the idempotency key so a retry cannot create a second refund.
      setMessage("The response could not be confirmed. Retry with the same details to retrieve the existing request; do not create a new refund.");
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
          <>
            <p role="status" style={{ marginTop: 14 }}>This case is resolved for the buyer. Seller funds remain held. A refund is complete only when Paystack reports <strong>processed</strong>.</p>
            <div style={{ marginTop: 12, padding: 14, border: "1px solid var(--border, #ddd)", borderRadius: 12 }}>
              <h3>Refund history</h3>
              {item.refunds?.length ? item.refunds.map((refund) => (
                <div key={refund.id} style={{ padding: "8px 0", borderBottom: "1px solid var(--border, #ddd)" }}>
                  <strong>{new Intl.NumberFormat("en-GH", { style: "currency", currency: refund.currency || "GHS" }).format(refund.amount)}</strong>
                  {" · "}{label(refund.status)}
                  {refund.providerStatus && refund.providerStatus !== refund.status ? ` · Paystack: ${label(refund.providerStatus)}` : ""}
                  <div><small>Reference {refund.reference} · {refund.createdAt ? new Date(refund.createdAt).toLocaleString("en-GH") : "time unavailable"}</small></div>
                  {!["processed", "failed"].includes(refund.status) && (
                    <button className="button button-soft" type="button" disabled={!!busy} onClick={() => void reconcileRefund(refund)} style={{ marginTop: 6 }}>
                      {busy === refund.id ? "Checking…" : "Reconcile with Paystack"}
                    </button>
                  )}
                </div>
              )) : <p>No refund requests recorded for this case.</p>}
              <label style={{ display: "block", marginTop: 12 }}>Refund amount (GHS)
                <input type="number" min="0.01" step="0.01" inputMode="decimal" value={refundAmounts[item._id] || ""} onChange={(event) => {
                  setRefundAmounts((current) => ({ ...current, [item._id]: event.target.value }));
                  setRefundKeys((current) => { const next = { ...current }; delete next[item._id]; return next; });
                }} placeholder="e.g. 120.00" />
              </label>
              <label style={{ display: "block", marginTop: 10 }}>Refund reason (10–1,000 characters)
                <textarea value={refundReasons[item._id] || ""} onChange={(event) => {
                  setRefundReasons((current) => ({ ...current, [item._id]: event.target.value.slice(0, 1000) }));
                  setRefundKeys((current) => { const next = { ...current }; delete next[item._id]; return next; });
                }} minLength={10} maxLength={1000} rows={2} placeholder="Explain the approved refund amount and reason." />
              </label>
              <button className="button button-primary" type="button" disabled={!!busy} onClick={() => void initiateRefund(item)} style={{ marginTop: 12 }}>
                {busy === item._id ? "Submitting…" : "Initiate Paystack refund"}
              </button>
            </div>
          </>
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
