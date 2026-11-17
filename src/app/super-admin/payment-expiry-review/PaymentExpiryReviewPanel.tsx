"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import AdminWorkspaceBrand from "@/components/AdminWorkspaceBrand";
import { ArrowLeft, RefreshCw, ShieldCheck, ClipboardList } from "lucide-react";

type ReviewOrder = {
  orderId: string; status: string; createdAt: string | null; total: number | null; currency: string;
  provider: string; paymentStatus: string; reason: string; reviewRequiredAt: string | null;
  retryAfter: string | null; attempts: number;
  lastReview: { reviewedAt: string | null; reviewedBy: string; note: string } | null;
};
function formatMoney(total: number | null, currency: string) {
  if (total === null) return "Not recorded";
  try { return new Intl.NumberFormat(undefined, { style: "currency", currency: /^[A-Z]{3}$/.test(currency) ? currency : "GHS" }).format(total); }
  catch { return `${total.toFixed(2)} ${currency}`; }
}
function formatDate(value: string | null) {
  if (!value) return "Not recorded";
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? "Not recorded" : date.toLocaleString();
}
export default function PaymentExpiryReviewPanel() {
  const [orders, setOrders] = useState<ReviewOrder[]>([]);
  const [message, setMessage] = useState("Loading payment-expiry review queue…");
  const [busy, setBusy] = useState(false);
  const [notes, setNotes] = useState<Record<string, string>>({});
  const [saving, setSaving] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<Record<string, string>>({});
  const load = useCallback(async () => {
    setBusy(true);
    try {
      const response = await fetch("/api/super-admin/payment-expiry-review", { cache: "no-store" });
      const data = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(data.error || "Unable to load payment-expiry reviews.");
      setOrders(Array.isArray(data.orders) ? data.orders : []);
      setMessage("");
    } catch (error) { setMessage(error instanceof Error ? error.message : "Unable to load payment-expiry reviews."); }
    finally { setBusy(false); }
  }, []);
  useEffect(() => { void load(); }, [load]);
  async function recordReview(order: ReviewOrder) {
    const note = (notes[order.orderId] || "").trim();
    if (note.length < 10 || note.length > 1000) {
      setFeedback(current => ({ ...current, [order.orderId]: "Enter a review note of 10–1000 characters." }));
      return;
    }
    if (!window.confirm("Record this audit note only? This does not verify payment, cancel the order, or release inventory.")) return;
    setSaving(order.orderId);
    setFeedback(current => ({ ...current, [order.orderId]: "" }));
    try {
      const response = await fetch("/api/super-admin/payment-expiry-review", {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ orderId: order.orderId, note })
      });
      const data = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(data.error || "Unable to record review note.");
      setFeedback(current => ({ ...current, [order.orderId]: data.message || "Review note recorded." }));
      setNotes(current => ({ ...current, [order.orderId]: "" }));
      await load();
    } catch (error) {
      setFeedback(current => ({ ...current, [order.orderId]: error instanceof Error ? error.message : "Unable to record review note." }));
    } finally { setSaving(null); }
  }
  return <main className="app-page"><div className="app-shell">
    <AdminWorkspaceBrand />
    <Link href="/super-admin" className="back-link"><ArrowLeft size={16} /> Super Admin dashboard</Link>
    <div className="page-title"><div><span className="section-kicker">SUPER ADMIN / FINANCIAL CONTROLS</span><h1>Unpaid payment-expiry review</h1><p>Orders with inconclusive payment verification. Verify status with the payment provider before any cancellation or inventory release.</p></div><span className="account-role"><ShieldCheck size={15} /> Recent MFA required</span></div>
    <div className="dashboard-card">
      <div className="card-heading"><ClipboardList /><div><h2>Payment review queue</h2><p>{orders.length} order(s) shown · maximum 100 · oldest review first</p></div><button type="button" className="button button-soft" disabled={busy} onClick={() => void load()}><RefreshCw size={16} /> {busy ? "Refreshing…" : "Refresh"}</button></div>
      <p className="form-message" role="status">Safety rule: recording a note only adds an audit entry. It does not mark payment as paid/failed, cancel an order, or release reserved inventory. The expiry worker retries provider verification every six hours.</p>
      {message && <div className="loading-card" role="status">{message}</div>}
      {!message && orders.length === 0 && <div className="loading-card">No unpaid orders currently require payment-expiry review.</div>}
      {!message && orders.map(order => <article className="advertise-review-item" key={order.orderId}>
        <div style={{ minWidth: 0, flex: 1 }}>
          <div className="page-title" style={{ marginBottom: 8 }}><div><b>Order {order.orderId}</b><p>Created: {formatDate(order.createdAt)}</p></div><span className="account-role">{order.status.replaceAll("_", " ")}</span></div>
          <p><b>Provider:</b> {order.provider} · <b>Payment status:</b> {order.paymentStatus}</p>
          <p><b>Order total:</b> {formatMoney(order.total, order.currency)}</p>
          <p><b>Review reason:</b> {order.reason.replaceAll("_", " ")}</p>
          <p><b>First flagged:</b> {formatDate(order.reviewRequiredAt)}</p>
          <p><b>Provider retry due:</b> {formatDate(order.retryAfter)}</p>
          <p><b>Verification attempts:</b> {order.attempts}</p>
          {order.lastReview && <div className="form-message"><b>Last audited note</b><p>{order.lastReview.note}</p><p>{order.lastReview.reviewedBy} · {formatDate(order.lastReview.reviewedAt)}</p></div>}
          <label htmlFor={`review-note-${order.orderId}`}>Audit note (10–1000 characters)</label>
          <textarea id={`review-note-${order.orderId}`} className="form-input" rows={3} maxLength={1000} value={notes[order.orderId] || ""} onChange={event => setNotes(current => ({ ...current, [order.orderId]: event.target.value }))} placeholder="Record what was checked and what follow-up is needed." disabled={saving === order.orderId} />
          <div className="card-heading" style={{ marginTop: 10 }}><button type="button" className="button button-primary" disabled={saving !== null || busy} onClick={() => void recordReview(order)}>{saving === order.orderId ? "Saving…" : "Record audit note"}</button></div>
          {feedback[order.orderId] && <p className="form-message" role="status">{feedback[order.orderId]}</p>}
        </div>
      </article>)}
    </div>
  </div></main>;
}
