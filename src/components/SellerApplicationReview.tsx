"use client";

import { useEffect, useState } from "react";
import { CheckCircle2, Clock3, RefreshCw, Store, UserRound, XCircle } from "lucide-react";

type SellerApplication = {
  id: string;
  reviewable: boolean;
  accountState: { role: string; sellerStatus: string } | null;
  applicant: {
    firstName: string;
    surname: string;
    email: string | null;
    phone: string | null;
  };
  application: {
    dateOfBirth: string | null;
    ghanaCardNumberMasked: string | null;
    ghanaCardReviewNote?: string | null;
    ghanaPostGpsAddress: string;
    shopLocation: string;
    townCity: string;
    storeName: string;
    description: string;
    country: string;
    region: string;
    businessCertificateNumber: string;
    ownershipType: string;
    companyName: string;
    dispatchLocation: string;
    referralSource: string;
    phoneVerified: boolean;
    emailVerified: boolean;
    businessDocumentCount: number;
    identityDocuments?: { ghanaCardFront: boolean; ghanaCardBack: boolean; passportPhoto: boolean };
    identityDocumentsAvailable?: { cardFront: boolean; cardBack: boolean; passportPhoto: boolean };
    businessType: string;
    submittedAt: string | null;
  };
};

type ApplicationResponse = {
  applications: SellerApplication[];
  count: number;
};

const businessTypeLabels: Record<string, string> = {
  retail: "Retail",
  wholesale: "Wholesale",
  suppliers: "Supplier",
  manufacturers: "Manufacturer"
};

function formatDate(value: string | null) {
  if (!value) return "Not recorded";
  const date = new Date(value);
  return Number.isNaN(date.getTime())
    ? "Not recorded"
    : new Intl.DateTimeFormat("en-GH", { dateStyle: "medium", timeStyle: "short" }).format(date);
}

export default function SellerApplicationReview() {
  const [applications, setApplications] = useState<SellerApplication[]>([]);
  const [message, setMessage] = useState("Loading seller applications…");
  const [busyId, setBusyId] = useState("");

  async function load() {
    setMessage("Loading seller applications…");
    try {
      const response = await fetch("/api/super-admin/seller-applications", { cache: "no-store" });
      const data = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(data.error || "Unable to load seller applications.");
      const result = data as ApplicationResponse;
      setApplications(Array.isArray(result.applications) ? result.applications : []);
      setMessage("");
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "Unable to load seller applications.");
    }
  }

  useEffect(() => { void load(); }, []);

  async function decide(application: SellerApplication, decision: "approve" | "reject") {
    let reason = "";
    if (decision === "reject") {
      const entered = window.prompt("Enter the reason for rejecting this application (at least 10 characters):");
      if (entered === null) return;
      reason = entered.trim();
      if (reason.length < 10 || reason.length > 1000) {
        setMessage("A rejection reason must contain between 10 and 1000 characters.");
        return;
      }
    } else if (!window.confirm(application.application.businessDocumentCount > 0
      ? `Approve ${application.applicant.firstName} ${application.applicant.surname} and enable vendor access? Confirm that you have reviewed the submitted business certificate. Approval will award the business verification badge.`
      : `Approve ${application.applicant.firstName} ${application.applicant.surname} and enable vendor access?`)) {
      return;
    }

    setBusyId(application.id);
    setMessage("");
    try {
      const response = await fetch("/api/super-admin/seller-applications", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ applicationId: application.id, decision, reason })
      });
      const data = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(data.error || "The seller decision could not be saved.");
      setMessage(data.message || "Seller application decision recorded.");
      await load();
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "The seller decision could not be saved.");
    } finally {
      setBusyId("");
    }
  }

  return (
    <section className="dashboard-card">
      <div className="card-heading">
        <Store />
        <div>
          <h2>Applications awaiting review</h2>
          <p>Review submitted seller details before enabling marketplace selling access.</p>
        </div>
      </div>

      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 12, marginBottom: 16 }}>
        <span style={{ color: "#66716a", fontSize: 13 }}>{applications.length} pending application{applications.length === 1 ? "" : "s"}</span>
        <button type="button" className="button button-soft" onClick={() => void load()} disabled={Boolean(busyId)}>
          <RefreshCw size={15} /> Refresh
        </button>
      </div>

      {message && <p className="form-message" role="status">{message}</p>}

      {!message && applications.length === 0 && (
        <div className="loading-card">
          <Clock3 size={20} />
          <p style={{ marginBottom: 0 }}>There are no seller applications awaiting review.</p>
        </div>
      )}

      <div style={{ display: "grid", gap: 14 }}>
        {applications.map((entry) => {
          const name = [entry.applicant.firstName, entry.applicant.surname].filter(Boolean).join(" ") || "Applicant";
          const details = entry.application;
          const busy = busyId === entry.id;
          return (
            <article key={entry.id} className="loading-card" style={{ display: "grid", gap: 13 }}>
              <div style={{ display: "flex", justifyContent: "space-between", gap: 12, alignItems: "flex-start", flexWrap: "wrap" }}>
                <div style={{ display: "flex", gap: 10, alignItems: "center" }}>
                  <UserRound size={20} />
                  <div>
                    <strong>{name}</strong>
                    <p style={{ margin: "3px 0 0", color: "#69736d", fontSize: 13 }}>{entry.applicant.email || entry.applicant.phone || "No contact details supplied"}</p>
                  </div>
                </div>
                <span className="account-role"><Clock3 size={14} /> Pending review</span>
              </div>

              <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(min(100%, 220px), 1fr))", gap: 10 }}>
                <div><small>Account type</small><p style={{ margin: "3px 0" }}><strong>{details.ownershipType === "company" ? "Company" : "Individual"}</strong></p></div>
                {details.ownershipType === "company" && <div><small>Registered company</small><p style={{ margin: "3px 0" }}><strong>{details.companyName || "Not supplied"}</strong></p></div>}
                <div><small>Store name</small><p style={{ margin: "3px 0" }}><strong>{details.storeName || "Not supplied"}</strong></p></div>
                <div><small>Business type</small><p style={{ margin: "3px 0" }}>{businessTypeLabels[details.businessType] || details.businessType || "Not supplied"}</p></div>
                <div><small>Location</small><p style={{ margin: "3px 0" }}>{[details.townCity, details.region, details.country].filter(Boolean).join(", ") || "Not supplied"}</p></div>
                <div><small>Shop location</small><p style={{ margin: "3px 0" }}>{details.shopLocation || "Not supplied"}</p></div>
                <div><small>Stock / dispatch location</small><p style={{ margin: "3px 0" }}>{details.dispatchLocation || "Not supplied"}</p></div>
                <div><small>Ghana Post GPS</small><p style={{ margin: "3px 0" }}>{details.ghanaPostGpsAddress || "Not supplied"}</p></div>
                <div><small>Contact email</small><p style={{ margin: "3px 0" }}>{entry.applicant.email || "Not supplied"} · {details.emailVerified ? "Verified" : "Not verified"}</p></div>
                <div><small>Contact phone</small><p style={{ margin: "3px 0" }}>{entry.applicant.phone || "Not supplied"} · {details.phoneVerified ? "Verified" : "Not verified"}</p></div>
                <div><small>Referral source</small><p style={{ margin: "3px 0" }}>{details.referralSource || "Not supplied"}</p></div>
                <div><small>Date of birth</small><p style={{ margin: "3px 0" }}>{details.dateOfBirth || "Not supplied"}</p></div>
                <div><small>Ghana Card</small><p style={{ margin: "3px 0" }}>{details.ghanaCardNumberMasked || "Not supplied (optional)"}</p>{details.ghanaCardReviewNote && <p style={{ margin: "3px 0" }}><strong>Check the card by eye:</strong> {details.ghanaCardReviewNote}</p>}</div>
                <div><small>Business certificate</small><p style={{ margin: "3px 0" }}>{details.businessCertificateNumber || "Not provided"}</p></div>
                <div><small>Business certificate documents</small><p style={{ margin: "3px 0", display: "flex", gap: 10, flexWrap: "wrap" }}>{details.businessDocumentCount > 0 ? Array.from({ length: Math.min(details.businessDocumentCount, 5) }, (_, index) => <a key={index} href={`/api/super-admin/seller-applications/${entry.id}/documents?kind=businessDocument&index=${index}`} target="_blank" rel="noreferrer">View certificate {index + 1}</a>) : details.ownershipType === "company" ? "Required — not received" : "Not provided (optional)"}</p></div>
                <div><small>Identity documents</small><p style={{ margin: "3px 0", display: "flex", gap: 10, flexWrap: "wrap" }}>
                  {([
                    ["cardFront", "Ghana Card front"],
                    ["cardBack", "Ghana Card back"],
                    ["passportPhoto", "Passport photo"]
                  ] as const).map(([kind, label]) => details.identityDocumentsAvailable?.[kind] ? <a key={kind} href={`/api/super-admin/seller-applications/${entry.id}/documents?kind=${kind}`} target="_blank" rel="noreferrer">{label}</a> : <span key={kind} style={{ color: "#69736d" }}>{label}: not available</span>)}
                </p></div>
                <div><small>Application submitted</small><p style={{ margin: "3px 0" }}>{formatDate(details.submittedAt)}</p></div>
              </div>

              <div className="seller-document-checklist" aria-label="Identity document receipt">
                <strong>Identity documents received</strong>
                {details.identityDocuments?.ghanaCardFront ? <a href={`/api/super-admin/seller-applications/${entry.id}/documents/ghana-card-front`} target="_blank" rel="noreferrer">View Ghana Card front</a> : <span>— Ghana Card front not received</span>}
                {details.identityDocuments?.ghanaCardBack ? <a href={`/api/super-admin/seller-applications/${entry.id}/documents/ghana-card-back`} target="_blank" rel="noreferrer">View Ghana Card back</a> : <span>— Ghana Card back not received</span>}
                {details.identityDocuments?.passportPhoto ? <a href={`/api/super-admin/seller-applications/${entry.id}/documents/passport-photo`} target="_blank" rel="noreferrer">View passport photo</a> : <span>— Passport photo not received</span>}
              </div>
              {details.description && <div><small>Business description</small><p style={{ margin: "4px 0 0", lineHeight: 1.6 }}>{details.description}</p></div>}

              {!entry.reviewable && (
                <p className="form-message" role="status">
                  This application does not match a pending seller account (current account state: {entry.accountState ? `${entry.accountState.role} / ${entry.accountState.sellerStatus}` : "linked account not found"}). Refresh or investigate the account before making a decision.
                </p>
              )}
              {entry.reviewable && (!details.emailVerified || !details.phoneVerified || (details.ownershipType === "company" && details.businessDocumentCount === 0)) && (
                <p className="form-message" role="status">
                  Approval is blocked until all requirements are met: {[
                    !details.emailVerified ? "email verification" : "",
                    !details.phoneVerified ? "mobile verification" : "",
                    details.ownershipType === "company" && details.businessDocumentCount === 0 ? "company registration document" : ""
                  ].filter(Boolean).join(", ")}. The applicant can still be rejected with a reason where appropriate.
                </p>
              )}

              <div style={{ display: "flex", gap: 9, flexWrap: "wrap" }}>
                <button type="button" className="button button-primary" disabled={busy || Boolean(busyId) || !entry.reviewable || !details.emailVerified || !details.phoneVerified || (details.ownershipType === "company" && details.businessDocumentCount === 0)} onClick={() => void decide(entry, "approve")}>
                  <CheckCircle2 size={16} /> {busy ? "Saving…" : "Approve seller"}
                </button>
                <button type="button" className="button button-soft" disabled={busy || Boolean(busyId) || !entry.reviewable} onClick={() => void decide(entry, "reject")}>
                  <XCircle size={16} /> Reject application
                </button>
              </div>
            </article>
          );
        })}
      </div>

      <p style={{ margin: "16px 0 0", color: "#69736d", fontSize: 12, lineHeight: 1.6 }}>
        Approval enables seller access; it does not verify payout-account ownership or authorize a payout. Rejection requires a reason and returns the account to buyer status so the applicant can apply again.
      </p>
    </section>
  );
}
