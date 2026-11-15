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
  role: string; sellerStatus: string | null; status: string; protectedAccount: boolean;
  createdAt: string | null; sanctionReason: string | null;
};
type Sanction = { id: string; targetId: string; targetRole: string; action: string; reason: string; status: string; actorType: string; nextStatus: string | null; createdAt: string | null };
type Payload = { summary: Summary; accounts: Account[]; sanctions: Sanction[]; pagination: { page: number; pageSize: number; totalItems: number; totalPages: number } };

export default function SuperAdminAccountsPage() {
  const [data, setData] = useState<Payload | null>(null);
  const [role, setRole] = useState("all");
  const [status, setStatus] = useState("all");
  const [query, setQuery] = useState("");
  const [page, setPage] = useState(1);
  const [message, setMessage] = useState("Loading account governance report…");
  const [busy, setBusy] = useState(false);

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

  async function act(account: Account, action: "suspend" | "reactivate" | "warn") {
    const label = action === "suspend" ? "suspend" : action === "reactivate" ? "reactivate" : "issue a formal warning to";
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
    } catch (error) { setMessage(error instanceof Error ? error.message : "Account action failed."); }
    finally { setBusy(false); }
  }

  const count = (value: number) => new Intl.NumberFormat("en-GH").format(value);
  const date = (value: string | null) => value ? new Date(value).toLocaleDateString("en-GB", { day: "2-digit", month: "short", year: "numeric" }) : "—";

  return <main className="app-page admin-dashboard-orange"><div className="app-shell">
    <AdminWorkspaceBrand />
    <Link href="/super-admin" className="back-link"><ArrowLeft size={16} /> Super Admin Control Centre</Link>
    <header className="page-title"><div><span className="section-kicker">SUPER ADMIN / GOVERNANCE</span><h1>Accounts & disciplinary control</h1><p>Review account totals, filter marketplace users, and apply reasoned, auditable warnings or suspensions.</p></div><span className="account-role"><ShieldCheck size={15} /> Super Admin only</span></header>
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
        <label>Account type<select value={role} onChange={e => { setRole(e.target.value); setPage(1); }}><option value="all">All marketplace accounts</option><option value="buyer">Buyers</option><option value="seller">Sellers</option><option value="business">Business / advertiser</option></select></label>
        <label>Account status<select value={status} onChange={e => { setStatus(e.target.value); setPage(1); }}><option value="all">All statuses</option><option value="active">Active</option><option value="suspended">Suspended by governance</option><option value="disabled">Other disabled accounts</option><option value="pending_seller">Pending seller review</option></select></label>
      </div>
      <form className="form-grid" style={{ marginBottom: 18 }} onSubmit={e => { e.preventDefault(); setPage(1); void load(); }}>
        <label>Search by name, email, phone or record ID<input value={query} onChange={e => setQuery(e.target.value)} maxLength={100} placeholder="Search accounts…" /></label>
        <div style={{ display: "flex", alignItems: "end", gap: 8 }}><button className="button button-primary" disabled={busy} type="submit">Search</button><button className="button button-secondary" type="button" disabled={busy} onClick={() => { setQuery(""); setPage(1); }}>Clear</button></div>
      </form>
      {!data ? <div className="loading-card">Account data is unavailable. Complete recent MFA verification and refresh.</div> : data.accounts.length === 0 ? <div className="loading-card">No accounts match these filters.</div> : <div style={{ overflowX: "auto" }}><table className="admin-table" style={{ width: "100%" }}><thead><tr><th>Account</th><th>Type</th><th>Status</th><th>Joined</th><th>Disciplinary actions</th></tr></thead><tbody>{data.accounts.map(account => <tr key={account.id}><td><strong>{[account.firstName, account.surname].filter(Boolean).join(" ") || "Unnamed account"}</strong><br /><small>{account.email || account.phone || account.id}</small></td><td>{account.role}{account.sellerStatus ? <><br /><small>Seller: {account.sellerStatus.replaceAll("_", " ")}</small></> : null}</td><td><span className="admin-dashboard-panel-status available">{account.status.replaceAll("_", " ")}</span>{account.sanctionReason ? <><br /><small>{account.sanctionReason}</small></> : null}</td><td>{date(account.createdAt)}</td><td><div className="advertise-review-actions">{account.status === "suspended" || account.status === "disabled" ? <button type="button" className="button button-primary" disabled={busy || account.protectedAccount} onClick={() => void act(account, "reactivate")}><CheckCircle2 size={14} /> Reactivate</button> : <button type="button" className="button button-secondary" disabled={busy || account.protectedAccount || account.status !== "active"} onClick={() => void act(account, "suspend")}><Ban size={14} /> Suspend</button>}<button type="button" className="button button-secondary" disabled={busy || account.protectedAccount} onClick={() => void act(account, "warn")}>Warn</button></div>{account.protectedAccount ? <small>Deletion-protected</small> : null}</td></tr>)}</tbody></table></div>}
      {data && <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 12, marginTop: 16 }}><small>{count(data.pagination.totalItems)} accounts · page {data.pagination.page} of {Math.max(1, data.pagination.totalPages)}</small><div className="advertise-review-actions"><button type="button" className="button button-secondary" disabled={busy || page <= 1} onClick={() => setPage(p => Math.max(1, p - 1))}>Previous</button><button type="button" className="button button-secondary" disabled={busy || page >= data.pagination.totalPages} onClick={() => setPage(p => p + 1)}>Next</button></div></div>}
    </section>
    <section className="dashboard-card" style={{ marginTop: 18 }}>
      <div className="card-heading"><ShieldAlert /><div><h2>Disciplinary history</h2><p>Recent warnings, suspensions and reactivations for accounts in the current directory page.</p></div></div>
      {!data || data.sanctions.length === 0 ? <div className="loading-card">No disciplinary records found for the accounts on this page.</div> : <div style={{ overflowX: "auto" }}><table className="admin-table" style={{ width: "100%" }}><thead><tr><th>Recorded</th><th>Account ID</th><th>Action</th><th>Reason</th><th>Outcome</th></tr></thead><tbody>{data.sanctions.map(item => <tr key={item.id}><td>{date(item.createdAt)}</td><td><small>{item.targetId}</small></td><td>{item.action.replaceAll("_", " ")}</td><td>{item.reason}</td><td>{item.nextStatus || item.status}</td></tr>)}</tbody></table></div>}
    </section>
  </div></main>;
}
