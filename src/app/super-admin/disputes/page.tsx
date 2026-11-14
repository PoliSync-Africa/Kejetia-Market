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
  refundStatus?: string | null;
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
    if (item.status !== "resolved_buyer" || item.refundStatus) return;
    const confirmation = "Request a full refund through Paystack for this buyer-resolved dispute? This is a financial action. If Paystack's response is uncertain, the order will remain held for reconciliation and must not be retried automatically.";
    if (!window.confirm(confirmation)) return;
    setBusy(item._id);
    setMessage("");
    try {
      const response = await fetch("/api/super-admin/disputes/refund", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ caseId: item._id }),
      });
      const data = await response.json().catch(() => ({}));
      if (!response.ok) {
        setMessage(data.error || "The refund could not be confirmed. Check the provider and refresh the queue before retrying.");
        await load();
        return;
      }
      setMessage(data.message || "Paystack refund status updated.");
      await load();
    } catch {
      setMessage("The refund result could not be confirmed. Do not retry automatically; refresh the queue and reconcile with Paystack.");
      await load();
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
            <p role="status">Buyer resolution recorded. Seller funds remain held until the refund outcome is confirmed.</p>
            {item.refundStatus ? (
              <p role="status">Refund status: <strong>{label(item.refundStatus)}</strong>. {item.refundStatus === "pending_reconciliation"
                ? "Check Paystack and reconcile this transaction before any further action."
                : item.refundStatus === "processing"
                  ? "Paystack accepted the request; confirm the final provider status before settlement."
                  : item.refundStatus === "processed"
                    ? "Paystack confirmed processing."
                    : "Do not retry automatically; check the provider record and audit trail."}</p>
            ) : (
              <button className="button button-primary" type="button" disabled={!!busy} onClick={() => void initiateRefund(item)}>
                {busy === item._id ? "Requesting refund…" : "Initiate full Paystack refund"}
              </button>
            )}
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
