"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { ArrowLeft, Ban, CheckCircle2, RefreshCw, ShieldAlert, ShieldCheck, Store, Users, Building2, Eye } from "lucide-react";
import AdminWorkspaceBrand from "@/components/AdminWorkspaceBrand";

type Summary = {
  totalSellers: number; activeSellers: number; suspendedSellers: number;
  totalBuyers: number; activeBuyers: number;
  totalBusinessAccounts: number; activeBusinessAccounts: number;
  totalMarketplaceAccounts: number;
  guests: { count: number | null; trackingAvailable: boolean; note: string };
};
type Account = {
  id: string; firstName: string; surname: string; email: string | null; phone: string | null;
  role: string; sellerStatus: string | null; status: string; adsFrozen?: boolean; protectedAccount: boolean; canGovern: boolean;
  createdAt: string | null; sanctionReason: string | null;
};
type Sanction = { id: string; targetId: string; targetRole: string; action: string; reason: string; status: string; actorType: string; nextStatus: string | null; createdAt: string | null };
type Activity = {
  account: { id: string; name: string; email: string | null; phone: string | null; role: string; sellerStatus: string | null; status: string; adsFrozen: boolean; canGovern: boolean; createdAt: string | null };
  totals: { activeSessions: number; lastSignIn: string | null; listings: number; liveListings: number; promotions: number; sanctions: number; complaintsFiled: number; complaintsAbout: number };
  timeline: Array<{ at: string; kind: string; text: string; source?: string; eventId?: string }>;
  note: string;
  sourceCoverage: Array<{ id: string; label: string; status: string; earliestAvailability: string; note: string }>;
  coverageStatus: string;
  earliestAvailableAt: string | null;
  historyUnavailable: boolean;
  recordedEvents: number;
  limitations: string[];
  pagination: { pageSize: number; nextCursor: string | null; hasMore: boolean };
};
type Payload = { summary: Summary; accounts: Account[]; sanctions: Sanction[]; pagination: { page: number; pageSize: number; totalItems: number; totalPages: number } };
type PrivateMessages = {
  accountId: string;
  source: string;
  coverage: { status: string; earliestAvailableAt: string | null; note: string };
  items: Array<{ id: string; conversationId: string; productId: string; senderId: string; recipientId: string; text: string; createdAt: string | null }>;
  pagination: { page: number; pageSize: number; totalItems: number; totalPages: number; hasMore: boolean };
};

type PrivateJobs = {
  account: { id: string; name: string; email: string | null; phone: string | null };
  activeProfile: { id: string; status: string; paymentStatus: string; discoverable: boolean; expiresAt: string | null; content: Record<string, unknown> } | null;
  vacancies: Array<{ id: string; title: string; status: string; paymentStatus: string; official: boolean; expiresAt: string | null }>;
  cvFiles: Array<{ id: string; filename: string; contentType: string; size: number; createdAt: string | null; deleted: boolean }>;
  applications: Array<{ id: string; vacancyId: string | null; applicantId: string | null; vacancyOwnerId: string | null; coverLetter: string; applicantContact: Record<string, unknown>; applicantProfile: Record<string, unknown> & { cvFileId?: string | null }; status: string; statusHistory: Array<{ status: string; actorId: string | null; at: string | null }>; createdAt: string | null; updatedAt: string | null }>;
  activitySummary: { submittedApplications: number; receivedApplications: number; retainedVacancies: number };
  items: Array<{ id: string; type: string; status: string; paymentStatus: string; version: number; content: Record<string, unknown>; hasCvReference: boolean; createdAt: string | null; updatedAt: string | null }>;
  coverage: { status: string; earliestAvailableAt: string | null; note: string };
  pagination: { page: number; pageSize: number; totalItems: number; totalPages: number; hasMore: boolean };
};
export default function SuperAdminAccountsPage() {
  const [data, setData] = useState<Payload | null>(null);
  const [role, setRole] = useState("all");
  const [status, setStatus] = useState("all");
  const [query, setQuery] = useState("");
  const [page, setPage] = useState(1);
  const [message, setMessage] = useState("Loading account governance report…");
  const [busy, setBusy] = useState(false);
  const [activity, setActivity] = useState<Activity | null>(null);
  const [privateMessages, setPrivateMessages] = useState<PrivateMessages | null>(null);
  const [privateJobs, setPrivateJobs] = useState<PrivateJobs | null>(null);

  const load = useCallback(async () => {
    setBusy(true);
    try {
      const params = new URLSearchParams({ role, status, page: String(page), pageSize: "25" });
      if (query.trim()) params.set("q", query.trim());
      const response = await fetch("/api/super-admin/accounts?" + params.toString(), { cache: "no-store", headers: { Accept: "application/json" } });
      const payload = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(payload.error || "Unable to load account governance data. Complete recent MFA verification and retry.");
      setData(payload as Payload);
      setMessage("");
    } catch (error) {
      setData(null);
      setMessage(error instanceof Error ? error.message : "Unable to load account governance data.");
    } finally { setBusy(false); }
  }, [role, status, page, query]);

  useEffect(() => { void load(); }, [load]);

  const trace = useCallback(async (id: string, cursor?: string | null) => {
    if (!cursor) { setPrivateMessages(null); setPrivateJobs(null); }
    setBusy(true); setMessage("");
    try {
      const params = new URLSearchParams({ id });
      if (cursor) params.set("cursor", cursor);
      const response = await fetch("/api/super-admin/accounts/activity?" + params.toString(), { cache: "no-store", headers: { Accept: "application/json" } });
      const payload = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(payload.error || "Account activity could not be loaded.");
      const nextActivity = payload as Activity;
      setActivity((previous) => cursor && previous && previous.account.id === nextActivity.account.id
        ? { ...nextActivity, timeline: [...previous.timeline, ...nextActivity.timeline] }
        : nextActivity);
      window.requestAnimationFrame(() => document.getElementById("account-activity")?.scrollIntoView({ behavior: "smooth", block: "start" }));
    } catch (error) { setMessage(error instanceof Error ? error.message : "Account activity could not be loaded."); }
    finally { setBusy(false); }
  }, []);

  async function inspectMessages(id: string, page = 1, append = false) {
    const reason = window.prompt("Enter the reason for accessing private buyer-vendor messages (minimum 10 characters):");
    if (reason === null) return;
    if (reason.trim().length < 10) { setMessage("Enter an access reason of at least 10 characters."); return; }
    setBusy(true); setMessage("");
    try {
      const response = await fetch("/api/super-admin/accounts/" + encodeURIComponent(id) + "/messages", {
        method: "POST",
        cache: "no-store",
        headers: { "Content-Type": "application/json", Accept: "application/json" },
        body: JSON.stringify({ reason: reason.trim(), page, pageSize: 25 })
      });
      const payload = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(payload.error || "Private messages could not be inspected.");
      const next = payload as PrivateMessages;
      setPrivateMessages(previous => append && previous?.accountId === id
        ? { ...next, items: [...previous.items, ...next.items] }
        : next);
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "Private messages could not be inspected.");
    } finally { setBusy(false); }
  }

  async function inspectJobs(id: string) {
    const reason = window.prompt("Enter the reason for accessing private Jobs & Careers drafts, applications and profile data (minimum 10 characters):");
    if (reason === null) return;
    if (reason.trim().length < 10) { setMessage("Enter an access reason of at least 10 characters."); return; }
    setBusy(true); setMessage("");
    try {
      const response = await fetch("/api/super-admin/accounts/" + encodeURIComponent(id) + "/jobs", {
        method: "POST", cache: "no-store",
        headers: { "Content-Type": "application/json", Accept: "application/json" },
        body: JSON.stringify({ reason: reason.trim(), page: 1, pageSize: 25 })
      });
      const payload = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(payload.error || "Private Jobs & Careers records could not be inspected.");
      setPrivateJobs(payload as PrivateJobs);
    } catch (error) { setMessage(error instanceof Error ? error.message : "Private Jobs & Careers records could not be inspected."); }
    finally { setBusy(false); }
  }

  async function downloadPrivateCv(fileId: string) {
    const reason = window.prompt("Enter the reason for accessing this private CV (minimum 10 characters):");
    if (reason === null) return;
    if (reason.trim().length < 10) { setMessage("Enter an access reason of at least 10 characters."); return; }
    setBusy(true); setMessage("");
    try {
      const response = await fetch("/api/jobs/cv/" + encodeURIComponent(fileId), {
        method: "POST", cache: "no-store",
        headers: { "Content-Type": "application/json", Accept: "application/octet-stream" },
        body: JSON.stringify({ reason: reason.trim() })
      });
      if (!response.ok) { const payload = await response.json().catch(() => ({})); throw new Error(payload.error || "Private CV could not be retrieved."); }
      const blob = await response.blob();
      const url = window.URL.createObjectURL(blob);
      const anchor = document.createElement("a"); anchor.href = url; anchor.download = "private-cv-" + fileId; anchor.rel = "noopener";
      document.body.appendChild(anchor); anchor.click(); anchor.remove(); window.URL.revokeObjectURL(url);
    } catch (error) { setMessage(error instanceof Error ? error.message : "Private CV could not be retrieved."); }
    finally { setBusy(false); }
  }
  // Complaints link here with ?account=<record ID> to open that account's activity directly.
  useEffect(() => {
    const id = new URLSearchParams(window.location.search).get("account") || "";
    if (/^[a-f\d]{24}$/i.test(id)) void trace(id);
  }, [trace]);

  async function act(account: Pick<Account, "id" | "firstName" | "surname" | "protectedAccount">, action: "suspend" | "reactivate" | "warn" | "freeze_ads" | "unfreeze_ads") {
    const label = action === "suspend" ? "suspend" : action === "reactivate" ? "reactivate" : action === "freeze_ads" ? "freeze advertising for" : action === "unfreeze_ads" ? "restore advertising for" : "issue a formal warning to";
    if (account.protectedAccount) { setMessage("This account has a deletion request and cannot be changed from this workspace."); return; }
    if (!window.confirm("Confirm action: " + label + " " + [account.firstName, account.surname].filter(Boolean).join(" ") + "?")) return;
    const reason = window.prompt("Enter a clear disciplinary reason (minimum 10 characters):");
    if (reason === null) return;
    if (reason.trim().length < 10) { setMessage("Enter a reason of at least 10 characters."); return; }
    setBusy(true); setMessage("");
    try {
      const response = await fetch("/api/super-admin/accounts", {
        method: "PATCH", headers: { "Content-Type": "application/json", Accept: "application/json" },
        body: JSON.stringify({ id: account.id, action, reason: reason.trim() })
      });
      const payload = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(payload.error || "Account action failed.");
      setMessage(payload.message || "Account action recorded.");
      await load();
      if (activity?.account.id === account.id) await trace(account.id);
    } catch (error) { setMessage(error instanceof Error ? error.message : "Account action failed."); }
    finally { setBusy(false); }
  }

  const count = (value: number) => new Intl.NumberFormat("en-GH").format(value);
  const date = (value: string | null) => value ? new Date(value).toLocaleDateString("en-GB", { day: "2-digit", month: "short", year: "numeric" }) : "—";

  return <main className="app-page admin-dashboard-orange"><div className="app-shell">
    <AdminWorkspaceBrand />
    <Link href="/super-admin" className="back-link"><ArrowLeft size={16} /> Super Admin Control Centre</Link>
    <header className="page-title"><div><span className="section-kicker">SUPER ADMIN / GOVERNANCE</span><h1>Accounts & disciplinary control</h1><p>Review account totals, trace an account&apos;s recorded activity, and apply reasoned, auditable warnings, advertising freezes or suspensions. User complaints are in the <Link href="/super-admin/complaints">complaints queue</Link>.</p></div><span className="account-role"><ShieldCheck size={15} /> Super Admin only</span></header>
    <div className="admin-dashboard-security-note" style={{ marginBottom: 20 }}><span className="admin-dashboard-security-icon"><ShieldAlert size={19} /></span><div><strong>Recent MFA required</strong><p>Account lists and disciplinary actions require a Super Admin session verified within the last 10 minutes. Suspensions revoke existing marketplace sessions.</p></div><Link href="/super-admin/step-up" className="admin-dashboard-panel-link">Verify session</Link></div>
    {message && <div className="form-message" role="status">{message}</div>}
    {data && <>
      <section className="metric-grid" aria-label="Account totals" style={{ marginBottom: 20 }}>
        <div className="metric-card"><Store /><span>Total sellers</span><strong>{count(data.summary.totalSellers)}</strong><small>{count(data.summary.activeSellers)} active · {count(data.summary.suspendedSellers)} suspended</small></div>
        <div className="metric-card"><Users /><span>Total buyers</span><strong>{count(data.summary.totalBuyers)}</strong><small>{count(data.summary.activeBuyers)} active</small></div>
        <div className="metric-card"><Building2 /><span>Business accounts</span><strong>{count(data.summary.totalBusinessAccounts)}</strong><small>{count(data.summary.activeBusinessAccounts)} active</small></div>
        <div className="metric-card"><Eye /><span>Guest visitors</span><strong>{data.summary.guests.trackingAvailable && data.summary.guests.count !== null ? count(data.summary.guests.count) : "Not measured"}</strong><small>Unique guest sessions are not currently tracked.</small></div>
      </section>
      <p className="admin-dashboard-footnote">Marketplace account totals are based on current user records. Business accounts use the existing advertiser-account flag; an account may have multiple marketplace capabilities. Guest visits are not counted because the platform does not yet have a reliable unique-guest analytics source.</p>
    </>}
    <section className="dashboard-card" style={{ marginTop: 18 }}>
      <div className="card-heading"><ShieldCheck /><div><h2>Account directory</h2><p>Search and filter account status. A reason is required for every disciplinary action.</p></div><button type="button" className="button button-secondary" disabled={busy} onClick={() => void load()}><RefreshCw size={15} /> Refresh</button></div>
      <div className="form-grid" style={{ marginBottom: 16 }}>
        <label>Account type<select value={role} onChange={e => { setRole(e.target.value); setPage(1); }}><option value="all">All platform accounts</option><option value="buyer">Buyers</option><option value="seller">Vendors</option><option value="business">Business / advertiser</option><option value="staff">Staff accounts</option><option value="super_admin">Super Admin accounts</option></select></label>
        <label>Account status<select value={status} onChange={e => { setStatus(e.target.value); setPage(1); }}><option value="all">All statuses</option><option value="active">Active</option><option value="suspended">Suspended by governance</option><option value="disabled">Other disabled accounts</option><option value="pending_seller">Pending seller review</option></select></label>
      </div>
      <form className="form-grid" style={{ marginBottom: 18 }} onSubmit={e => { e.preventDefault(); setPage(1); void load(); }}>
        <label>Search by name, email, phone or record ID<input value={query} onChange={e => setQuery(e.target.value)} maxLength={100} placeholder="Search accounts…" /></label>
        <div style={{ display: "flex", alignItems: "end", gap: 8 }}><button className="button button-primary" disabled={busy} type="submit">Search</button><button className="button button-secondary" type="button" disabled={busy} onClick={() => { setQuery(""); setPage(1); }}>Clear</button></div>
      </form>
      {!data ? <div className="loading-card">Account data is unavailable. Complete recent MFA verification and refresh.</div> : data.accounts.length === 0 ? <div className="loading-card">No accounts match these filters.</div> : <div style={{ overflowX: "auto" }}><table className="admin-table" style={{ width: "100%" }}><thead><tr><th>Account</th><th>Type</th><th>Status</th><th>Joined</th><th>Disciplinary actions</th></tr></thead><tbody>{data.accounts.map(account => <tr key={account.id}><td><strong>{[account.firstName, account.surname].filter(Boolean).join(" ") || "Unnamed account"}</strong><br /><small>{account.email || account.phone || account.id}</small></td><td>{account.role}{account.sellerStatus ? <><br /><small>Seller: {account.sellerStatus.replaceAll("_", " ")}</small></> : null}</td><td><span className="admin-dashboard-panel-status available">{account.status.replaceAll("_", " ")}</span>{account.sanctionReason ? <><br /><small>{account.sanctionReason}</small></> : null}</td><td>{date(account.createdAt)}</td><td><div className="advertise-review-actions">{account.canGovern ? <>{account.status === "suspended" || account.status === "disabled" ? <button type="button" className="button button-primary" disabled={busy || account.protectedAccount} onClick={() => void act(account, "reactivate")}><CheckCircle2 size={14} /> Reactivate</button> : <button type="button" className="button button-secondary" disabled={busy || account.protectedAccount || account.status !== "active"} onClick={() => void act(account, "suspend")}><Ban size={14} /> Suspend</button>}<button type="button" className="button button-secondary" disabled={busy || account.protectedAccount} onClick={() => void act(account, "warn")}>Warn</button><button type="button" className="button button-secondary" disabled={busy || account.protectedAccount} onClick={() => void act(account, account.adsFrozen ? "unfreeze_ads" : "freeze_ads")}>{account.adsFrozen ? "Restore ads" : "Freeze ads"}</button></> : <small>Read-only account</small>}<button type="button" className="button button-secondary" disabled={busy} onClick={() => void trace(account.id)}><Eye size={14} /> Activity</button></div>{account.adsFrozen ? <small>Advertising frozen</small> : null}{account.protectedAccount ? <small>Deletion-protected</small> : null}</td></tr>)}</tbody></table></div>}
      {data && <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 12, marginTop: 16 }}><small>{count(data.pagination.totalItems)} accounts · page {data.pagination.page} of {Math.max(1, data.pagination.totalPages)}</small><div className="advertise-review-actions"><button type="button" className="button button-secondary" disabled={busy || page <= 1} onClick={() => setPage(p => Math.max(1, p - 1))}>Previous</button><button type="button" className="button button-secondary" disabled={busy || page >= data.pagination.totalPages} onClick={() => setPage(p => p + 1)}>Next</button></div></div>}
    </section>
    {activity && <section id="account-activity" className="dashboard-card" style={{ marginTop: 18 }}>
      <div className="card-heading"><Eye /><div><h2>Account activity: {activity.account.name}</h2><p>{activity.account.phone || activity.account.email || activity.account.id} · {activity.account.role}{activity.account.sellerStatus ? ` · seller ${activity.account.sellerStatus.replaceAll("_", " ")}` : ""} · {activity.account.status.replaceAll("_", " ")}{activity.account.adsFrozen ? " · advertising frozen" : ""}</p></div><button type="button" className="button button-secondary" disabled={busy} onClick={() => void inspectJobs(activity.account.id)}><Eye size={14} /> Inspect Jobs records</button><button type="button" className="button button-secondary" disabled={busy} onClick={() => void inspectMessages(activity.account.id)}><Eye size={14} /> Inspect buyer-vendor messages</button><button type="button" className="button button-secondary" onClick={() => { setActivity(null); setPrivateMessages(null); setPrivateJobs(null); }}>Close</button></div>
      <p><small>Record ID: {activity.account.id}</small></p>
      <section className="metric-grid" aria-label="Account activity totals" style={{ marginBottom: 16 }}>
        <div className="metric-card"><span>Signed-in sessions</span><strong>{count(activity.totals.activeSessions)}</strong><small>Last sign-in: {activity.totals.lastSignIn ? new Date(activity.totals.lastSignIn).toLocaleString() : "none recorded"}</small></div>
        <div className="metric-card"><span>Listings</span><strong>{count(activity.totals.listings)}</strong><small>{count(activity.totals.liveListings)} live</small></div>
        <div className="metric-card"><span>Complaints about this account</span><strong>{count(activity.totals.complaintsAbout)}</strong><small>{count(activity.totals.complaintsFiled)} sent by this account (latest 10 each)</small></div>
        <div className="metric-card"><span>Sanctions</span><strong>{count(activity.totals.sanctions)}</strong><small>{count(activity.totals.promotions)} recent promotions</small></div>
      </section>
      {activity.account.canGovern && <div className="advertise-review-actions" style={{ marginBottom: 16 }}>
        <button type="button" className="button button-secondary" disabled={busy} onClick={() => void act({ id: activity.account.id, firstName: activity.account.name, surname: "", protectedAccount: false }, "warn")}>Warn</button>
        <button type="button" className="button button-secondary" disabled={busy} onClick={() => void act({ id: activity.account.id, firstName: activity.account.name, surname: "", protectedAccount: false }, activity.account.adsFrozen ? "unfreeze_ads" : "freeze_ads")}>{activity.account.adsFrozen ? "Restore ads" : "Freeze ads"}</button>
        {activity.account.status === "active" ? <button type="button" className="button button-dark" disabled={busy} onClick={() => void act({ id: activity.account.id, firstName: activity.account.name, surname: "", protectedAccount: false }, "suspend")}><Ban size={14} /> Suspend</button> : activity.account.status !== "deletion_requested" ? <button type="button" className="button button-primary" disabled={busy} onClick={() => void act({ id: activity.account.id, firstName: activity.account.name, surname: "", protectedAccount: false }, "reactivate")}><CheckCircle2 size={14} /> Reactivate</button> : null}
      </div>}
      {activity.timeline.length === 0 ? <div className="loading-card">No recorded activity was found in available sources. This does not prove that no activity occurred.</div> : <div style={{ overflowX: "auto" }}><table className="admin-table" style={{ width: "100%" }}><thead><tr><th>When</th><th>Type</th><th>What happened</th></tr></thead><tbody>{activity.timeline.map((event, index) => <tr key={event.at + index}><td>{new Date(event.at).toLocaleString()}</td><td>{event.kind}</td><td style={{ overflowWrap: "anywhere" }}>{event.text}</td></tr>)}</tbody></table></div>}
      {activity.pagination.hasMore && <div style={{ marginTop: 16 }}><button type="button" className="button button-secondary" disabled={busy} onClick={() => void trace(activity.account.id, activity.pagination.nextCursor)}>Load more activity</button></div>}
      <p className="admin-dashboard-footnote">{activity.note}</p>
      <section aria-label="Activity source coverage" style={{ marginTop: 18 }}>
        <h3>History coverage and limitations</h3>
        <p className="admin-dashboard-footnote">Overall coverage: {activity.coverageStatus}. {activity.earliestAvailableAt ? "Earliest verified event: " + new Date(activity.earliestAvailableAt).toLocaleString() : "Exact earliest available date is not verified."} {activity.historyUnavailable ? "Some history may be unavailable; missing events are not reconstructed." : ""}</p>
        <div style={{ overflowX: "auto" }}>
          <table className="admin-table" style={{ width: "100%" }}>
            <thead><tr><th>Source</th><th>Coverage</th><th>Earliest availability</th><th>Limitations</th></tr></thead>
            <tbody>{activity.sourceCoverage.map(source => <tr key={source.id}><td>{source.label}</td><td>{source.status}</td><td>{source.earliestAvailability.replaceAll("_", " ")}</td><td style={{ overflowWrap: "anywhere" }}>{source.note}</td></tr>)}</tbody>
          </table>
        </div>
        {activity.limitations.length > 0 && <ul>{activity.limitations.map((limitation, index) => <li key={index}>{limitation}</li>)}</ul>}
        <p className="admin-dashboard-footnote">The event count shown here covers only the records loaded for this response, not a verified lifetime total.</p>
      </section>
    </section>}
    {privateJobs && <section className="dashboard-card" style={{ marginTop: 18 }}>
      <div className="card-heading"><Eye /><div><h2>Private Jobs & Careers records</h2><p>{privateJobs.account.name} · {privateJobs.account.email || privateJobs.account.phone || privateJobs.account.id}</p></div><button type="button" className="button button-secondary" onClick={() => setPrivateJobs(null)}>Close Jobs records</button></div>
      <p className="admin-dashboard-footnote">This inspection is access-logged and read-only. Private CV files are downloaded separately and each download requires a reason. Coverage: {privateJobs.coverage.status}. {privateJobs.coverage.note}</p>
      <section className="metric-grid" aria-label="Jobs account summary">
        <div className="metric-card"><span>Drafts loaded</span><strong>{privateJobs.items.length}</strong><small>{privateJobs.pagination.totalItems} retained drafts in total</small></div>
        <div className="metric-card"><span>Applications submitted</span><strong>{privateJobs.activitySummary.submittedApplications}</strong></div>
        <div className="metric-card"><span>Applications received</span><strong>{privateJobs.activitySummary.receivedApplications}</strong></div>
        <div className="metric-card"><span>Vacancies loaded</span><strong>{privateJobs.vacancies.length}</strong></div>
      </section>
      {privateJobs.activeProfile && <div className="loading-card"><strong>Job-seeker profile</strong><p>Status: {privateJobs.activeProfile.status} · payment: {privateJobs.activeProfile.paymentStatus} · {privateJobs.activeProfile.discoverable ? "discoverable" : "not discoverable"} · expiry: {date(privateJobs.activeProfile.expiresAt)}</p><pre style={{ whiteSpace: "pre-wrap", overflowWrap: "anywhere" }}>{JSON.stringify(privateJobs.activeProfile.content, null, 2)}</pre></div>}
      <h3>Vacancies</h3>
      {privateJobs.vacancies.length === 0 ? <p>No retained vacancies found.</p> : <div style={{ overflowX: "auto" }}><table className="admin-table" style={{ width: "100%" }}><thead><tr><th>Vacancy</th><th>Status</th><th>Payment</th><th>Expiry</th><th>Type</th></tr></thead><tbody>{privateJobs.vacancies.map(item => <tr key={item.id}><td>{item.title}<br /><small>{item.id}</small></td><td>{item.status}</td><td>{item.paymentStatus}</td><td>{date(item.expiresAt)}</td><td>{item.official ? "Official Kejetia" : "Hirer listing"}</td></tr>)}</tbody></table></div>}
      <h3>Private drafts</h3>
      {privateJobs.items.length === 0 ? <p>No retained private drafts found in this page.</p> : <div style={{ overflowX: "auto" }}><table className="admin-table" style={{ width: "100%" }}><thead><tr><th>Type</th><th>Status</th><th>Payment</th><th>Version</th><th>Updated</th><th>Draft content</th></tr></thead><tbody>{privateJobs.items.map(item => <tr key={item.id}><td>{item.type}</td><td>{item.status}</td><td>{item.paymentStatus}</td><td>{item.version}</td><td>{date(item.updatedAt)}</td><td><details><summary>View draft</summary><pre style={{ whiteSpace: "pre-wrap", overflowWrap: "anywhere" }}>{JSON.stringify(item.content, null, 2)}</pre></details></td></tr>)}</tbody></table></div>}
      <h3>Private CV files</h3>
      {privateJobs.cvFiles.length === 0 ? <p>No retained CV file metadata found for this account.</p> : <div style={{ overflowX: "auto" }}><table className="admin-table" style={{ width: "100%" }}><thead><tr><th>File</th><th>Type</th><th>Size</th><th>Uploaded</th><th>Access</th></tr></thead><tbody>{privateJobs.cvFiles.map(file => <tr key={file.id}><td>{file.filename}<br /><small>{file.id}</small></td><td>{file.contentType}</td><td>{Math.ceil(file.size / 1024)} KB</td><td>{date(file.createdAt)}</td><td>{file.deleted ? "Deleted — content unavailable" : <button type="button" className="button button-secondary" disabled={busy} onClick={() => void downloadPrivateCv(file.id)}>Access CV (audited)</button>}</td></tr>)}</tbody></table></div>}
      <h3>Applications and status history</h3>
      {privateJobs.applications.length === 0 ? <p>No retained applications found.</p> : <div style={{ overflowX: "auto" }}><table className="admin-table" style={{ width: "100%" }}><thead><tr><th>Application</th><th>Applicant / hirer</th><th>Status history</th><th>Cover letter</th><th>Private CV</th></tr></thead><tbody>{privateJobs.applications.map(item => <tr key={item.id}><td><small>{item.id}</small><br />Created: {date(item.createdAt)}</td><td><small>Applicant: {item.applicantId || "unknown"}<br />Hirer: {item.vacancyOwnerId || "unknown"}</small><br />{String(item.applicantContact.name || "")}<br />{String(item.applicantContact.email || "")}<br />{String(item.applicantContact.phone || "")}</td><td>{item.statusHistory.length ? item.statusHistory.map((event, index) => <div key={item.id + "-status-" + index}>{date(event.at)} — {event.status} <small>{event.actorId ? "(" + event.actorId + ")" : ""}</small></div>) : <div>{item.status} — no retained status history</div>}</td><td style={{ whiteSpace: "pre-wrap", overflowWrap: "anywhere" }}>{item.coverLetter}</td><td>{typeof item.applicantProfile.cvFileId === "string" && item.applicantProfile.cvFileId ? <button type="button" className="button button-secondary" disabled={busy} onClick={() => void downloadPrivateCv(String(item.applicantProfile.cvFileId))}>Access CV (audited)</button> : "No CV attached"}</td></tr>)}</tbody></table></div>}
    </section>}
    {privateMessages && <section className="dashboard-card" style={{ marginTop: 18 }}>
      <div className="card-heading"><Eye /><div><h2>Private buyer-vendor messages</h2><p>Account ID: {privateMessages.accountId} · {privateMessages.pagination.totalItems} retained messages</p></div><button type="button" className="button button-secondary" onClick={() => setPrivateMessages(null)}>Close messages</button></div>
      <p className="admin-dashboard-footnote">Privileged access is logged. Message inspection is read-only and does not mark messages as read.</p>
      <p className="admin-dashboard-footnote">Coverage: {privateMessages.coverage.status}. {privateMessages.coverage.note}</p>
      {privateMessages.items.length === 0 ? <div className="loading-card">No retained buyer-vendor messages were found for this account.</div> : <div style={{ overflowX: "auto" }}><table className="admin-table" style={{ width: "100%" }}><thead><tr><th>When</th><th>Conversation</th><th>Sender</th><th>Recipient</th><th>Message</th></tr></thead><tbody>{privateMessages.items.map(item => <tr key={item.id}><td>{item.createdAt ? new Date(item.createdAt).toLocaleString() : "Timestamp unavailable"}</td><td><small>{item.conversationId}</small></td><td><small>{item.senderId}</small></td><td><small>{item.recipientId}</small></td><td style={{ whiteSpace: "pre-wrap", overflowWrap: "anywhere" }}>{item.text}</td></tr>)}</tbody></table></div>}
      {privateMessages.pagination.hasMore && <div style={{ marginTop: 16 }}><button type="button" className="button button-secondary" disabled={busy} onClick={() => void inspectMessages(privateMessages.accountId, privateMessages.pagination.page + 1, true)}>Load more messages</button></div>}
    </section>}
    <section className="dashboard-card" style={{ marginTop: 18 }}>
      <div className="card-heading"><ShieldAlert /><div><h2>Disciplinary history</h2><p>Recent warnings, suspensions and reactivations for accounts in the current directory page.</p></div></div>
      {!data || data.sanctions.length === 0 ? <div className="loading-card">No disciplinary records found for the accounts on this page.</div> : <div style={{ overflowX: "auto" }}><table className="admin-table" style={{ width: "100%" }}><thead><tr><th>Recorded</th><th>Account ID</th><th>Action</th><th>Reason</th><th>Outcome</th></tr></thead><tbody>{data.sanctions.map(item => <tr key={item.id}><td>{date(item.createdAt)}</td><td><small>{item.targetId}</small></td><td>{item.action.replaceAll("_", " ")}</td><td>{item.reason}</td><td>{item.nextStatus || item.status}</td></tr>)}</tbody></table></div>}
    </section>
  </div></main>;
}
