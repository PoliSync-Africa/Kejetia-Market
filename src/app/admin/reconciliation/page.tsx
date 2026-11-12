"use client";

import AdminWorkspaceBrand from "@/components/AdminWorkspaceBrand";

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

type Decision = "approve_manual_review" | "reject";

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
  const [decisionBusy, setDecisionBusy] = useState<string | null>(null);
  const [decisionReasons, setDecisionReasons] = useState<Record<string, string>>({});
  const [decisionMessage, setDecisionMessage] = useState<Record<string, string>>({});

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

  async function recordDecision(item: ReviewRequest, decision: Decision) {
    const key = `${item.orderId}:${item.requestId}`;
    const reason = (decisionReasons[key] || "").trim();
    if (reason.length < 10 || reason.length > 1000) {
      setDecisionMessage((current) => ({ ...current, [key]: "Enter a reason of 10–1000 characters before recording a decision." }));
      return;
    }
    const actionLabel = decision === "reject" ? "reject this reconciliation request" : "approve this request for manual review";
    if (!window.confirm(`Confirm you want to ${actionLabel}? This will not transfer funds.`)) return;

    setDecisionBusy(key);
    setDecisionMessage((current) => ({ ...current, [key]: "" }));
    try {
      const response = await fetch("/api/super-admin/reconciliation/decision", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ orderId: item.orderId, requestId: item.requestId, decision, reason })
      });
      const data = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(data.error || "Unable to record the decision.");
      setDecisionMessage((current) => ({
        ...current,
        [key]: decision === "reject"
          ? "Rejection recorded and audited. Funds remain held."
          : "Manual-review decision recorded and audited. Funds remain held; no payout was initiated."
      }));
      setDecisionReasons((current) => ({ ...current, [key]: "" }));
      await loadRequests();
    } catch (error) {
      setDecisionMessage((current) => ({
        ...current,
        [key]: error instanceof Error ? error.message : "Unable to record the decision."
      }));
    } finally {
      setDecisionBusy(null);
    }
  }

  return (
    <main className="app-page">
      <div className="app-shell">
        <AdminWorkspaceBrand />
        <Link href="/account" className="back-link"><ArrowLeft size={16} /> Account</Link>
        <div className="page-title">
          <div>
            <span className="section-kicker">SUPER ADMIN / FINANCIAL CONTROLS</span>
            <h1>Seller reconciliation review</h1>
            <p>Inspect seller requests after the buyer confirmation window. Document a decision with a reason before proceeding.</p>
          </div>
          <span className="account-role"><ShieldCheck size={15} /> Super Admin only</span>
        </div>

        <div className="dashboard-card" style={{ marginBottom: 20 }}>
          <div className="card-heading">
            <ClipboardList />
            <div><h2>Manual review queue</h2><p>{requests.length} request(s) shown · maximum 100 · newest first</p></div>
            <button type="button" className="button button-soft" disabled={busy} onClick={() => void loadRequests()}><RefreshCw size={16} /> {busy ? "Refreshing…" : "Refresh"}</button>
          </div>
          <p className="form-message" role="status">Financial safeguard: recording a decision does not transfer funds. Approved requests remain pending separate authorized action; rejected requests remain held pending any separately authorized resolution.</p>
          {message && <div className="loading-card" role="status">{message}</div>}
          {!message && requests.length === 0 && <div className="loading-card">No reconciliation requests currently require manual review.</div>}
          {!message && requests.length > 0 && (
            <div className="advertise-status-list">
              {requests.map((request) => {
                const canDecide = ["pending_manual_review", "under_review"].includes(request.status);
                const key = `${request.orderId}:${request.requestId}`;
                return (
                  <article className="advertise-review-item" key={`${request.orderId}:${request.requestId || request.itemId}`}>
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
                      <p><b>24-hour confirmation window ended:</b> {formatDate(request.eligibleAfter)}</p>
                      <p><b>Payout:</b> Held. This dashboard does not initiate transfers.</p>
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
                      {canDecide && (
                        <section className="dashboard-card" style={{ marginTop: 16 }}>
                          <h3>Record a decision</h3>
                          <label htmlFor={`decision-reason-${key}`}>Decision reason (required, 10–1000 characters)</label>
                          <textarea
                            id={`decision-reason-${key}`}
                            className="form-input"
                            rows={3}
                            maxLength={1000}
                            value={decisionReasons[key] || ""}
                            onChange={(event) => setDecisionReasons((current) => ({ ...current, [key]: event.target.value }))}
                            placeholder="Document the evidence reviewed and why this decision is appropriate."
                            disabled={decisionBusy === key}
                          />
                          <div className="card-heading" style={{ marginTop: 12, flexWrap: "wrap" }}>
                            <button type="button" className="button button-primary" disabled={decisionBusy !== null || busy} onClick={() => void recordDecision(request, "approve_manual_review")}>
                              {decisionBusy === key ? "Saving…" : "Approve for manual review"}
                            </button>
                            <button type="button" className="button button-soft" disabled={decisionBusy !== null || busy} onClick={() => void recordDecision(request, "reject")}>
                              Reject request
                            </button>
                          </div>
                          {decisionMessage[key] && <p className="form-message" role="status">{decisionMessage[key]}</p>}
                        </section>
                      )}
                      {!canDecide && <p className="form-message">This request already has a recorded decision or is not currently eligible for a new decision.</p>}
                    </div>
                  </article>
                );
              })}
            </div>
          )}
        </div>
      </div>
    </main>
  );
}
