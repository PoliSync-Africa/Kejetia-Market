"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import "./jobs-admin.css";
import { ArrowLeft, BriefcaseBusiness, Download, RefreshCw, Search, ShieldCheck } from "lucide-react";

type Vacancy = { id: string; title: string; employerName: string | null; location: string | null; status: string; paymentStatus: string; official: boolean; publishedAt: string | null; expiresAt: string | null; ownerId: string | null };
type Account = { id: string; firstName: string; surname: string; email: string | null; phone: string | null; role: string };
type Draft = { id: string; type: string; status: string; paymentStatus: string; version: number; content: Record<string, unknown>; createdAt: string | null; updatedAt: string | null };
type Application = { id: string; applicantId: string | null; vacancyOwnerId?: string | null; vacancyId?: string | null; coverLetter: string; applicantContact?: { name?: string; email?: string | null; phone?: string | null }; applicantProfile: Record<string, unknown>; status: string; createdAt: string | null };
type ActiveProfile = { id: string; status: string; paymentStatus: string; discoverable: boolean; autoRenewEnabled: boolean; expiresAt: string | null; content: Record<string, unknown> };
type AccountVacancy = { id: string; title: string; status: string; paymentStatus: string; official: boolean; expiresAt: string | null };

const blank = { title: "", description: "", location: "", employmentType: "full-time", workplaceArrangement: "on-site", applicationEmail: "", applicationPhone: "", applicationUrl: "", reason: "", applicationMethods: ["kejetia"] as string[] };

export default function SuperAdminJobsPage() {
  const [vacancies, setVacancies] = useState<Vacancy[]>([]);
  const [accounts, setAccounts] = useState<Account[]>([]);
  const [drafts, setDrafts] = useState<Draft[]>([]);
  const [activeProfile, setActiveProfile] = useState<ActiveProfile | null>(null);
  const [accountVacancies, setAccountVacancies] = useState<AccountVacancy[]>([]);
  const [accountApplications, setAccountApplications] = useState<Application[]>([]);
  const [applications, setApplications] = useState<Application[]>([]);
  const [form, setForm] = useState(blank);
  const [accountQuery, setAccountQuery] = useState("");
  const [accessReason, setAccessReason] = useState("");
  const [selectedAccount, setSelectedAccount] = useState<Account | null>(null);
  const [selectedVacancy, setSelectedVacancy] = useState<Vacancy | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");

  const loadVacancies = useCallback(async () => {
    const response = await fetch("/api/super-admin/jobs?page=1&pageSize=50", { cache: "no-store" });
    const data = await response.json().catch(() => ({}));
    if (!response.ok) throw new Error(data.error || "Jobs could not be loaded.");
    setVacancies(Array.isArray(data.items) ? data.items : []);
  }, []);

  useEffect(() => { void loadVacancies().catch(reason => setError(reason instanceof Error ? reason.message : "Jobs could not be loaded.")); }, [loadVacancies]);

  function updateForm<K extends keyof typeof blank>(key: K, value: (typeof blank)[K]) {
    setForm(current => ({ ...current, [key]: value }));
  }

  async function createOfficialVacancy(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault(); setBusy(true); setError(""); setMessage("");
    try {
      const response = await fetch("/api/super-admin/jobs", {
        method: "POST", headers: { "Content-Type": "application/json" }, cache: "no-store",
        body: JSON.stringify(form)
      });
      const data = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(data.error || "Official vacancy could not be published.");
      setMessage("Official Kejetia vacancy published without a listing fee. Expires " + new Intl.DateTimeFormat("en-GH", { dateStyle: "medium" }).format(new Date(data.expiresAt)) + ".");
      setForm(blank);
      await loadVacancies();
    } catch (reason) { setError(reason instanceof Error ? reason.message : "Official vacancy could not be published."); }
    finally { setBusy(false); }
  }

  async function searchAccounts(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault(); setBusy(true); setError(""); setMessage("");
    try {
      const params = new URLSearchParams({ q: accountQuery.trim(), role: "all", status: "all", page: "1", pageSize: "25" });
      const response = await fetch("/api/super-admin/accounts?" + params, { cache: "no-store" });
      const data = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(data.error || "Account search failed.");
      setAccounts(Array.isArray(data.accounts) ? data.accounts : []);
      setDrafts([]); setActiveProfile(null); setAccountVacancies([]); setAccountApplications([]);
      setSelectedAccount(null);
    } catch (reason) { setError(reason instanceof Error ? reason.message : "Account search failed."); }
    finally { setBusy(false); }
  }

  async function inspectDrafts(account: Account) {
    if (accessReason.trim().length < 10) { setError("Enter a clear access reason of at least 10 characters before inspecting private drafts."); return; }
    setBusy(true); setError(""); setMessage(""); setSelectedAccount(account);
    try {
      const response = await fetch("/api/super-admin/accounts/" + encodeURIComponent(account.id) + "/jobs", {
        method: "POST", headers: { "Content-Type": "application/json" }, cache: "no-store",
        body: JSON.stringify({ reason: accessReason, page: 1, pageSize: 50 })
      });
      const data = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(data.error || "Private drafts could not be inspected.");
      setDrafts(Array.isArray(data.items) ? data.items : []);
      setActiveProfile(data.activeProfile || null);
      setAccountVacancies(Array.isArray(data.vacancies) ? data.vacancies : []);
      setAccountApplications(Array.isArray(data.applications) ? data.applications : []);
      setMessage("Private account Jobs & Careers access was recorded. Coverage: " + String(data.coverage?.status || "recorded") + ".");
    } catch (reason) { setError(reason instanceof Error ? reason.message : "Private drafts could not be inspected."); }
    finally { setBusy(false); }
  }

  async function inspectApplications(vacancy: Vacancy) {
    if (accessReason.trim().length < 10) { setError("Enter a clear access reason of at least 10 characters before inspecting applications."); return; }
    setBusy(true); setError(""); setMessage(""); setSelectedVacancy(vacancy);
    try {
      const response = await fetch("/api/super-admin/jobs/" + encodeURIComponent(vacancy.id) + "/applications", {
        method: "POST", headers: { "Content-Type": "application/json" }, cache: "no-store",
        body: JSON.stringify({ reason: accessReason, page: 1, pageSize: 50 })
      });
      const data = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(data.error || "Applications could not be inspected.");
      setApplications(Array.isArray(data.items) ? data.items : []);
      setMessage("Private application access was recorded.");
    } catch (reason) { setError(reason instanceof Error ? reason.message : "Applications could not be inspected."); }
    finally { setBusy(false); }
  }

  async function downloadCv(fileId: string) {
    if (accessReason.trim().length < 10) { setError("Enter a clear access reason before downloading a private CV."); return; }
    setBusy(true); setError("");
    try {
      const response = await fetch("/api/jobs/cv/" + encodeURIComponent(fileId), {
        method: "POST", headers: { "Content-Type": "application/json" }, cache: "no-store",
        body: JSON.stringify({ reason: accessReason })
      });
      if (!response.ok) {
        const data = await response.json().catch(() => ({}));
        throw new Error(data.error || "CV download failed.");
      }
      const blob = await response.blob();
      const url = URL.createObjectURL(blob);
      const anchor = document.createElement("a");
      anchor.href = url; anchor.download = "private-cv"; anchor.rel = "noopener";
      document.body.appendChild(anchor); anchor.click(); anchor.remove();
      URL.revokeObjectURL(url);
      setMessage("CV access was logged before the private file was returned.");
    } catch (reason) { setError(reason instanceof Error ? reason.message : "CV download failed."); }
    finally { setBusy(false); }
  }

  return <main className="super-admin-console jobs-admin-console">
    <header className="jobs-admin-header">
      <Link href="/super-admin" className="jobs-admin-back"><ArrowLeft size={16}/> Super Admin dashboard</Link>
      <span className="jobs-eyebrow"><BriefcaseBusiness size={15}/> JOBS & CAREERS CONTROL CENTRE</span>
      <h1>Jobs & Careers administration</h1>
      <p>Official Kejetia vacancies are fee-exempt. Private drafts, applications and CVs require recent MFA, a recorded reason and audited access.</p>
    </header>
    {error && <p className="jobs-alert jobs-alert-error" role="alert">{error}</p>}
    {message && <p className="jobs-alert jobs-alert-success" role="status">{message}</p>}

    <section className="jobs-admin-panel">
      <div className="jobs-admin-section-heading"><ShieldCheck size={20}/><div><h2>Publish an official Kejetia vacancy</h2><p>These official platform vacancies do not require the GH₵50 employer package.</p></div></div>
      <form className="jobs-admin-form" onSubmit={createOfficialVacancy}>
        <label>Job title<input required minLength={3} maxLength={160} value={form.title} onChange={event => updateForm("title", event.target.value)}/></label>
        <label>Location<input maxLength={100} value={form.location} onChange={event => updateForm("location", event.target.value)} placeholder="Ghana or a specific region"/></label>
        <div className="jobs-admin-two-col">
          <label>Employment type<select value={form.employmentType} onChange={event => updateForm("employmentType", event.target.value)}><option value="full-time">Full-time</option><option value="part-time">Part-time</option><option value="contract">Contract</option><option value="temporary">Temporary</option><option value="internship">Internship</option><option value="volunteer">Volunteer</option></select></label>
          <label>Work arrangement<select value={form.workplaceArrangement} onChange={event => updateForm("workplaceArrangement", event.target.value)}><option value="on-site">On-site</option><option value="hybrid">Hybrid</option><option value="remote">Remote</option></select></label>
        </div>
        <label>Job description<textarea required minLength={20} maxLength={12000} rows={5} value={form.description} onChange={event => updateForm("description", event.target.value)}/></label>
        <fieldset><legend>Application methods</legend>{(["kejetia","direct","external"] as const).map(method => <label key={method}><input type="checkbox" checked={form.applicationMethods.includes(method)} onChange={event => updateForm("applicationMethods", event.target.checked ? [...new Set([...form.applicationMethods,method])] : form.applicationMethods.filter(value => value !== method))}/>{method === "kejetia" ? "Apply on Kejetia" : method === "direct" ? "Contact by email or phone" : "External application URL"}</label>)}</fieldset>
        {form.applicationMethods.includes("direct") && <div className="jobs-admin-two-col"><label>Application email<input type="email" value={form.applicationEmail} onChange={event => updateForm("applicationEmail", event.target.value)}/></label><label>Application phone<input value={form.applicationPhone} onChange={event => updateForm("applicationPhone", event.target.value)}/></label></div>}
        {form.applicationMethods.includes("external") && <label>HTTPS application URL<input type="url" value={form.applicationUrl} onChange={event => updateForm("applicationUrl", event.target.value)} placeholder="https://"/></label>}
        <label>Audit reason (required)<textarea required minLength={10} maxLength={500} rows={2} value={form.reason} onChange={event => updateForm("reason", event.target.value)} placeholder="Why is this official vacancy being published?"/></label>
        <button className="jobs-button jobs-button-primary" disabled={busy} type="submit">{busy ? "Publishing…" : "Publish official vacancy — fee exempt"}</button>
      </form>
    </section>

    <section className="jobs-admin-panel">
      <div className="jobs-admin-section-heading"><BriefcaseBusiness size={20}/><div><h2>Vacancies and applications</h2><p>Recent job records; private applications are never shown until you request audited access.</p></div><button type="button" className="jobs-button jobs-button-secondary" onClick={() => void loadVacancies().catch(reason => setError(reason instanceof Error ? reason.message : "Refresh failed."))}><RefreshCw size={15}/> Refresh</button></div>
      <div className="jobs-admin-table">{vacancies.map(vacancy => <article className="jobs-admin-row" key={vacancy.id}><div><strong>{vacancy.title}</strong><span>{vacancy.employerName || "Employer"} · {vacancy.location || "Ghana"}</span><small>{vacancy.status} · {vacancy.paymentStatus}{vacancy.official ? " · official fee-exempt" : ""}</small></div><button type="button" className="jobs-button jobs-button-secondary" disabled={busy} onClick={() => void inspectApplications(vacancy)}>Inspect applications</button></article>)}{vacancies.length === 0 && <p className="jobs-empty">No vacancies found.</p>}</div>
    </section>

    <section className="jobs-admin-panel">
      <div className="jobs-admin-section-heading"><Search size={20}/><div><h2>Find an account and inspect private drafts</h2><p>Search by name, email, phone or account ID. Use only for an authorised purpose.</p></div></div>
      <label className="jobs-admin-reason">Access reason (used for private drafts, applications and CVs)<textarea rows={2} maxLength={500} value={accessReason} onChange={event => setAccessReason(event.target.value)} placeholder="At least 10 characters explaining the authorised review"/></label>
      <form className="jobs-admin-search" onSubmit={searchAccounts}><input value={accountQuery} onChange={event => setAccountQuery(event.target.value)} placeholder="Name, email, phone or account ID" aria-label="Search account"/><button className="jobs-button jobs-button-primary" disabled={busy} type="submit">Search accounts</button></form>
      {accounts.map(account => <article className="jobs-admin-row" key={account.id}><div><strong>{account.firstName} {account.surname}</strong><span>{account.email || "No email"} · {account.phone || "No phone"}</span><small>{account.role} · {account.id}</small></div><button type="button" className="jobs-button jobs-button-secondary" disabled={busy} onClick={() => void inspectDrafts(account)}>Inspect private drafts</button></article>)}
      {selectedAccount && <div className="jobs-admin-private-results">
        <h3>Retained Jobs & Careers records for {selectedAccount.firstName} {selectedAccount.surname}</h3>
        <p className="jobs-small-note">This is a bounded retained-record view, not a reconstruction of deleted drafts or events that were never recorded.</p>
        <h4>Job-seeker profile</h4>
        {!activeProfile ? <p className="jobs-empty">No retained paid profile found.</p> : <article className="jobs-admin-private-card"><strong>{String(activeProfile.content.title || "Job-seeker profile")}</strong><span>{activeProfile.status} · {activeProfile.paymentStatus} · discoverable: {activeProfile.discoverable ? "yes" : "no"} · expires {activeProfile.expiresAt || "unknown"}</span><p>{String(activeProfile.content.summary || "").slice(0,1500)}</p>{Array.isArray(activeProfile.content.skills) && <p>{activeProfile.content.skills.map(String).join(" · ")}</p>}{typeof activeProfile.content.cvFileId === "string" && <button className="jobs-button jobs-button-secondary" type="button" disabled={busy} onClick={() => void downloadCv(String(activeProfile.content.cvFileId))}><Download size={15}/> Access private CV</button>}</article>}
        <h4>Private drafts</h4>
        {drafts.length === 0 ? <p className="jobs-empty">No retained drafts found.</p> : drafts.map(draft => <article className="jobs-admin-private-card" key={draft.id}><strong>{String(draft.content.title || draft.type)}</strong><span>{draft.type} · {draft.status} · {draft.paymentStatus} · version {draft.version}</span><p>{String(draft.content.summary || draft.content.description || "").slice(0,1000)}</p>{typeof draft.content.cvFileId === "string" && <button className="jobs-button jobs-button-secondary" type="button" disabled={busy} onClick={() => void downloadCv(String(draft.content.cvFileId))}><Download size={15}/> Access private CV</button>}</article>)}
        <h4>Recent vacancies</h4>
        {accountVacancies.length === 0 ? <p className="jobs-empty">No retained vacancies found.</p> : accountVacancies.map(vacancy => <article className="jobs-admin-private-card" key={vacancy.id}><strong>{vacancy.title}</strong><span>{vacancy.status} · {vacancy.paymentStatus}{vacancy.official ? " · official fee-exempt" : ""} · expires {vacancy.expiresAt || "unknown"}</span></article>)}
        <h4>Recent applications (submitted or received)</h4>
        {accountApplications.length === 0 ? <p className="jobs-empty">No retained applications found.</p> : accountApplications.map(application => <article className="jobs-admin-private-card" key={application.id}><strong>Application · {application.status}</strong><span>Applicant: {application.applicantId || "unknown"} · Vacancy: {application.vacancyId || "unknown"} · {application.createdAt || "date unavailable"}</span><p>{application.coverLetter}</p><p>{String(application.applicantProfile.summary || "").slice(0,1000)}</p>{typeof application.applicantProfile.cvFileId === "string" && <button className="jobs-button jobs-button-secondary" type="button" disabled={busy} onClick={() => void downloadCv(String(application.applicantProfile.cvFileId))}><Download size={15}/> Access private CV</button>}</article>)}
      </div>}
    </section>

    {selectedVacancy && <section className="jobs-admin-panel"><h2>Private applications — {selectedVacancy.title}</h2><p className="jobs-small-note">This view is audit-logged. Do not export or share private applicant information outside an authorised purpose.</p>{applications.length === 0 ? <p className="jobs-empty">No applications were found for this vacancy.</p> : applications.map(application => <article className="jobs-admin-private-card" key={application.id}><strong>Application · {application.status}</strong><span>{application.applicantContact?.name || "Applicant"} · {application.applicantContact?.email || application.applicantId || "Contact unavailable"} · {application.applicantContact?.phone || "No phone"} · {application.createdAt ? new Date(application.createdAt).toLocaleString("en-GH") : "Date unavailable"}</span><p>{application.coverLetter}</p><p><strong>{String(application.applicantProfile.headline || "Candidate profile")}</strong></p><p>{String(application.applicantProfile.summary || "")}</p>{Array.isArray(application.applicantProfile.skills) && <p>{application.applicantProfile.skills.map(String).join(" · ")}</p>}{typeof application.applicantProfile.cvFileId === "string" && <button className="jobs-button jobs-button-secondary" type="button" disabled={busy} onClick={() => void downloadCv(String(application.applicantProfile.cvFileId))}><Download size={15}/> Access private CV</button>}</article>)}</section>}
  </main>;
}
