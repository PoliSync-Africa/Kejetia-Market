import { redirect } from "next/navigation";
import { getCurrentSuperAdmin } from "@/lib/super-admin-auth";
import { useEffect, useState } from "react";
import Link from "next/link";

export const dynamic = "force-dynamic";

export default async function SuperAdminPayoutVerificationPage() {
  const session = await getCurrentSuperAdmin();
  if (!session) redirect("/super-admin/login");

  const recentMfa = await getCurrentSuperAdmin({ requireRecentMfa: true });
  if (!recentMfa) redirect("/super-admin/step-up");

  return <PayoutVerificationPanel />;
}

import { useEffect, useState } from "react";
import Link from "next/link";

type ReviewItem = {
  userId: string;
  sellerName: string;
  sellerEmail: string | null;
  provider: string;
  accountNumber: string | null;
  accountNumberMasked: string;
  accountHolderName: string | null;
  registeredIdentityNames: string[];
  status: string;
  phoneControlVerifiedAt: string | null;
  updatedAt: string | null;
  detailsAvailable: boolean;
};

type QueueResponse = { items: ReviewItem[]; count: number; note: string };

export default function PayoutVerificationPanel() {
  const [items, setItems] = useState<ReviewItem[]>([]);
  const [walletNames, setWalletNames] = useState<Record<string, string>>({});
  const [evidenceReferences, setEvidenceReferences] = useState<Record<string, string>>({});
  const [reasons, setReasons] = useState<Record<string, string>>({});
  const [busyUserId, setBusyUserId] = useState("");
  const [loading, setLoading] = useState(true);
  const [message, setMessage] = useState("");

  async function loadQueue() {
    setLoading(true);
    try {
      const response = await fetch("/api/super-admin/payout-verification", { cache: "no-store" });
      const result = await response.json().catch(() => ({}));
      if (!response.ok) {
        if (response.status === 403) throw new Error("Recent MFA is required. Complete Super Admin step-up verification, then return here.");
        throw new Error(result.error || "Could not load the payout verification queue.");
      }
      const queue = result as QueueResponse;
      setItems(Array.isArray(queue.items) ? queue.items : []);
      setMessage(queue.note || "");
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "Could not load the payout verification queue.");
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => { void loadQueue(); }, []);

  async function review(item: ReviewItem, decision: "approve" | "reject") {
    const evidenceReference = (evidenceReferences[item.userId] || "").trim();
    const reason = (reasons[item.userId] || "").trim();
    const verifiedWalletName = (walletNames[item.userId] || "").trim();

    if (evidenceReference.length < 5) {
      setMessage("Enter the provider verification reference or internal support case ID before recording a decision.");
      return;
    }
    if (reason.length < 10) {
      setMessage("Enter a meaningful review reason of at least 10 characters.");
      return;
    }
    if (decision === "approve" && verifiedWalletName.length < 2) {
      setMessage("Enter the wallet owner name exactly as shown in the authorized provider channel.");
      return;
    }

    setBusyUserId(item.userId);
    setMessage("");
    try {
      const response = await fetch("/api/super-admin/payout-verification", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        cache: "no-store",
        body: JSON.stringify({
          userId: item.userId,
          decision,
          verifiedWalletName,
          evidenceReference,
          reason
        })
      });
      const result = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(result.error || "The review could not be recorded.");
      await loadQueue();
      setMessage(result.message || "Review recorded.");
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "The review could not be recorded.");
    } finally {
      setBusyUserId("");
    }
  }

  return (
    <main className="app-page admin-dashboard-orange">
      <div className="app-shell">
        <div className="page-title">
          <div>
            <span className="section-kicker">SUPER ADMIN / PAYOUT SECURITY</span>
            <h1>Mobile Money ownership review</h1>
            <p>Review wallet ownership only after checking an authorized mobile-network or payment-provider record.</p>
          </div>
          <Link href="/super-admin" className="button button-soft">Back to Super Admin</Link>
        </div>

        <section className="dashboard-card">
          <h2>Review rules</h2>
          <p>SMS confirms control of the phone number, not the wallet&apos;s registered owner. Use the official provider/telco channel, record its case or verification reference, and approve only when the observed wallet-owner name exactly matches both the saved account-holder name and an approved seller identity name. A screenshot or seller statement alone is not proof.</p>
          <p className="form-message" role="status">Recent MFA is required. This review changes verification status only; it never initiates a transfer.</p>
          <div className="form-actions">
            <button type="button" className="button button-primary" onClick={() => void loadQueue()} disabled={loading || Boolean(busyUserId)}>
              {loading ? "Refreshing…" : "Refresh queue"}
            </button>
            <Link href="/super-admin/step-up" className="button button-soft">Refresh MFA verification</Link>
          </div>
        </section>

        {message && <p className="form-message" role="status">{message}</p>}
        {loading ? <section className="dashboard-card"><p className="muted">Loading review queue…</p></section> : null}
        {!loading && items.length === 0 ? (
          <section className="dashboard-card">
            <h2>No pending reviews</h2>
            <p className="muted">There are no Mobile Money destinations awaiting wallet-ownership review.</p>
          </section>
        ) : null}

        {items.map((item) => (
          <section className="dashboard-card" key={item.userId}>
            <div className="card-heading">
              <div>
                <h2>{item.sellerName}</h2>
                <p>{item.sellerEmail || "No seller email available"} · {item.provider}</p>
              </div>
              <span className="account-role">Phone control verified</span>
            </div>
            <div className="form-grid">
              <div className="loading-card">
                <small>Saved account number</small>
                <h3>{item.accountNumber || item.accountNumberMasked}</h3>
                <p className="muted">Full number is shown only to Super Admin with recent MFA.</p>
              </div>
              <div className="loading-card">
                <small>Saved account-holder name</small>
                <h3>{item.accountHolderName || "Protected details unavailable"}</h3>
                <p className="muted">Entered by the seller; this is not independent proof of ownership.</p>
              </div>
              <div className="loading-card">
                <small>Approved seller identity name(s)</small>
                <h3>{item.registeredIdentityNames.length ? item.registeredIdentityNames.join(" / ") : "Identity unavailable"}</h3>
                <p className="muted">The observed wallet-owner name must match an approved name.</p>
              </div>
            </div>
            {!item.detailsAvailable ? (
              <p className="form-message" role="alert">Protected payout details could not be decrypted, so this record cannot be approved. Contact support.</p>
            ) : (
              <div className="form-stack">
                <label className="field-label">
                  Wallet owner name from provider/telco record
                  <input
                    value={walletNames[item.userId] || ""}
                    onChange={(event) => setWalletNames((state) => ({ ...state, [item.userId]: event.target.value.slice(0, 160) }))}
                    autoComplete="off"
                    maxLength={160}
                    placeholder="Enter the exact registered wallet name"
                  />
                </label>
                <label className="field-label">
                  Evidence reference
                  <input
                    value={evidenceReferences[item.userId] || ""}
                    onChange={(event) => setEvidenceReferences((state) => ({ ...state, [item.userId]: event.target.value.slice(0, 160) }))}
                    autoComplete="off"
                    maxLength={160}
                    placeholder="Provider reference or internal support case ID"
                  />
                </label>
                <label className="field-label">
                  Review reason
                  <textarea
                    value={reasons[item.userId] || ""}
                    onChange={(event) => setReasons((state) => ({ ...state, [item.userId]: event.target.value.slice(0, 1000) }))}
                    maxLength={1000}
                    rows={3}
                    placeholder="Summarize the provider check and why this decision is justified."
                  />
                </label>
                <div className="form-actions">
                  <button type="button" className="button button-primary" onClick={() => void review(item, "approve")} disabled={Boolean(busyUserId) || loading}>
                    {busyUserId === item.userId ? "Recording…" : "Approve ownership"}
                  </button>
                  <button type="button" className="button button-soft" onClick={() => void review(item, "reject")} disabled={Boolean(busyUserId) || loading}>
                    Reject destination
                  </button>
                </div>
              </div>
            )}
          </section>
        ))}
      </div>
    </main>
  );
}
