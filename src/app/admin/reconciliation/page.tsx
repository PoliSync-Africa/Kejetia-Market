"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { ArrowLeft, ClipboardList, ExternalLink, RefreshCw, ShieldCheck } from "lucide-react";

type ReviewRequest = {
  orderId: string;
  orderStatus: string;
  paymentStatus: string;
  requestId: string;
  itemId: string;
  sellerId: string;
  sellerName: string;
  productName: string;
  reason: string;
  evidence: string[];
  status: string;
  requestedAt: string | null;
  deliveredAt: string | null;
  eligibleAfter: string | null;
  payoutDecision: string;
};

function formatDate(value: string | null) {
  if (!value) return "Not recorded";
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? "Not recorded" : date.toLocaleString();
}

function safeEvidenceUrl(value: string) {
  try {
    const url = new URL(value);
    return url.protocol === "https:" || url.protocol === "http:" ? url.toString() : null;
  } catch {
    return null;
  }
}

export default function ReconciliationReviewPage() {
  const [requests, setRequests] = useState<ReviewRequest[]>([]);
  const [message, setMessage] = useState("Loading reconciliation requests…");
  const [busy, setBusy] = useState(false);

  const loadRequests = useCallback(async () => {
    setBusy(true);
    try {
      const response = await fetch("/api/super-admin/reconciliation", { cache: "no-store" });
      const data = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(data.error || "Unable to load reconciliation requests.");
      setRequests(Array.isArray(data.requests) ? data.requests : []);
      setMessage("");
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "Unable to load reconciliation requests.");
    } finally {
      setBusy(false);
    }
  }, []);

  useEffect(() => { void loadRequests(); }, [loadRequests]);

  return (
    <main className="app-page">
      <div className="app-shell">
        <Link href="/account" className="back-link"><ArrowLeft size={16} /> Account</Link>
        <div className="page-title">
          <div>
            <span className="section-kicker">SUPER ADMIN / FINANCIAL CONTROLS</span>
            <h1>Seller reconciliation review</h1>
            <p>Inspect seller requests after the buyer confirmation window. Review evidence and order context before making any separate, documented decision.</p>
          </div>
          <span className="account-role"><ShieldCheck size={15} /> Super Admin only</span>
        </div>

        <div className="dashboard-card" style={{ marginBottom: 20 }}>
          <div className="card-heading">
            <ClipboardList />
            <div><h2>Manual review queue</h2><p>{requests.length} request(s) shown · maximum 100 · newest first</p></div>
            <button type="button" className="button button-soft" disabled={busy} onClick={() => void loadRequests()}><RefreshCw size={16} /> {busy ? "Refreshing…" : "Refresh"}</button>
          </div>
          <p className="form-message" role="status">Safety control: this screen is read-only. Viewing a request does not approve it or authorize, schedule, or initiate a payout.</p>
          {message && <div className="loading-card" role="status">{message}</div>}
          {!message && requests.length === 0 && <div className="loading-card">No reconciliation requests currently require manual review.</div>}
          {!message && requests.length > 0 && (
            <div className="advertise-status-list">
              {requests.map((request) => (
                <article className="advertise-review-item" key={request.requestId || request.orderId + request.itemId}>
                  <div style={{ minWidth: 0, flex: 1 }}>
                    <div className="page-title" style={{ marginBottom: 8 }}>
                      <div>
                        <b>{request.productName}</b>
                        <p>Order {request.orderId} · Request {request.requestId || "ID unavailable"}</p>
                      </div>
                      <span className="account-role">{request.status.replaceAll("_", " ")}</span>
                    </div>
                    <p><b>Seller:</b> {request.sellerName} ({request.sellerId})</p>
                    <p><b>Reason:</b> {request.reason || "No reason supplied"}</p>
                    <p><b>Order/payment:</b> {request.orderStatus} / {request.paymentStatus}</p>
                    <p><b>Requested:</b> {formatDate(request.requestedAt)}</p>
                    <p><b>Seller-marked delivered:</b> {formatDate(request.deliveredAt)}</p>
                    <p><b>72-hour window ended:</b> {formatDate(request.eligibleAfter)}</p>
                    <p><b>Payout:</b> Held pending manual decision; no transfer initiated.</p>
                    <div>
                      <b>Evidence</b>
                      {request.evidence.length === 0 ? <p>No evidence links attached.</p> : (
                        <ul>
                          {request.evidence.map((item, index) => {
                            const url = safeEvidenceUrl(item);
                            return <li key={item + index}>{url ? <a href={url} target="_blank" rel="noopener noreferrer">Open evidence {index + 1} <ExternalLink size={13} /></a> : <span>Evidence {index + 1}: {item}</span>}</li>;
                          })}
                        </ul>
                      )}
                    </div>
                  </div>
                </article>
              ))}
            </div>
          )}
        </div>
      </div>
    </main>
  );
}
