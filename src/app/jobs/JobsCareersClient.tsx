"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { BriefcaseBusiness, Building2, Clock3, FileText, MapPin, Search, ShieldCheck, Trash2 } from "lucide-react";
import "./jobs.css";

type Draft = { id: string; type: "seeker_profile" | "vacancy"; content: Record<string, unknown>; version: number; lastSavedAt: string; createdAt: string };
type Vacancy = { id: string; title: string; employerName?: string; location?: string; employmentType?: string; workplaceArrangement?: string; description?: string; skills?: string[]; applicationMethods?: string[]; applicationUrl?: string; applicationEmail?: string; applicationPhone?: string; deadline?: string | null; applicationsClosed?: boolean; salaryDisclosure?: string; salaryMin?: number | null; salaryMax?: number | null; benefits?: string; hours?: string; contractType?: string; duties?: string; qualifications?: string; experience?: string; publishedAt?: string; expiresAt?: string };
type CvFile = { id: string; fileName: string; contentType: string; sizeBytes: number; createdAt: string | null };
type Candidate = { id: string; displayName: string; title: string; summary: string; skills: string[]; qualifications: string; experience: string; education: string; location: string; employmentTypes: string[]; availability: string; expiresAt: string | null };
type MyProfile = { id: string; title: string; summary: string; discoverable: boolean; status: string; paymentStatus: string; activatedAt: string | null; expiresAt: string | null };
type MyVacancy = { id: string; title: string; status: string; paymentStatus: string; publishedAt: string | null; expiresAt: string | null; deadline: string | null; createdAt: string | null };
type Application = { id: string; vacancyId: string; vacancyTitle: string; employerName: string; location: string; perspective: "applicant" | "employer"; applicantName?: string; coverLetter: string; cvFileId?: string | null; status: string; statusHistory: Array<{status:string;createdAt:string}>; createdAt: string | null; updatedAt: string | null };
type Mode = "seeker_profile" | "vacancy";

const emptyContent = (mode: Mode) => mode === "seeker_profile"
  ? { title: "", summary: "", skills: "", qualifications: "", experience: "", education: "", location: "", employmentTypes: "", availability: "", discoverable: false }
  : { title: "", employerName: "", employerDescription: "", location: "", workplaceArrangement: "on-site", employmentType: "full-time", description: "", duties: "", skills: "", qualifications: "", experience: "", salaryDisclosure: "not_disclosed", applicationMethods: ["kejetia"], applicationEmail: "", applicationPhone: "", applicationUrl: "", showApplicationContact: false };

function displayDate(value?: string) {
  if (!value) return "Not available";
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? "Not available" : new Intl.DateTimeFormat("en-GH", { dateStyle: "medium" }).format(date);
}

export default function JobsPage() {
  const [mode, setMode] = useState<Mode>("seeker_profile");
  const modeRef = useRef(mode);
  modeRef.current = mode;
  const [content, setContent] = useState<Record<string, unknown>>(emptyContent("seeker_profile"));
  const contentRef = useRef(content);
  contentRef.current = content;
  const [drafts, setDrafts] = useState<Draft[]>([]);
  const [jobs, setJobs] = useState<Vacancy[]>([]);
  const [candidates, setCandidates] = useState<Candidate[]>([]);
  const [myProfile, setMyProfile] = useState<MyProfile | null>(null);
  const [myVacancies, setMyVacancies] = useState<MyVacancy[]>([]);
  const [directoryMode, setDirectoryMode] = useState<"jobs" | "candidates">("jobs");
  const [query, setQuery] = useState("");
  const [locationFilter, setLocationFilter] = useState("");
  const [employmentFilter, setEmploymentFilter] = useState("");
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [loading, setLoading] = useState(true);
  const [editing, setEditing] = useState<Draft | null>(null);
  const [signedIn, setSignedIn] = useState<boolean | null>(null);
  const [selectedVacancyDraftIds, setSelectedVacancyDraftIds] = useState<string[]>([]);
  const [selectedRenewalVacancyIds, setSelectedRenewalVacancyIds] = useState<string[]>([]);
  const [cvFiles, setCvFiles] = useState<CvFile[]>([]);
  const [cvUploadBusy, setCvUploadBusy] = useState(false);
  const [applications, setApplications] = useState<Application[]>([]);
  const [applyTo, setApplyTo] = useState<Vacancy | null>(null);
  const [coverLetter, setCoverLetter] = useState("");
  const [selectedCvFileId, setSelectedCvFileId] = useState("");
  const [applyBusy, setApplyBusy] = useState(false);
  const [pendingReference, setPendingReference] = useState("");
  const clientRequestIdRef = useRef("");
  const lastSavedSnapshotRef = useRef("");
  const saveInFlightRef = useRef(false);

  const loadDrafts = useCallback(async () => {
    const response = await fetch("/api/jobs/drafts", { cache: "no-store" });
    const data = await response.json().catch(() => ({}));
    if (response.ok) { setDrafts(Array.isArray(data.items) ? data.items : []); setSignedIn(true); }
    else if (response.status === 401) setSignedIn(false);
    else throw new Error(data.error || "Your drafts could not be loaded.");
  }, []);

  const loadCandidates = useCallback(async (q = "", location = "") => {
    const params = new URLSearchParams(); if (q) params.set("q", q); if (location) params.set("location", location);
    const response = await fetch("/api/jobs/candidates?" + params.toString(), { cache: "no-store" });
    const data = await response.json().catch(() => ({}));
    if (!response.ok) throw new Error(data.error || "Candidate profiles could not be loaded.");
    setCandidates(Array.isArray(data.items) ? data.items : []);
  }, []);

  const loadMyJobs = useCallback(async () => {
    const response = await fetch("/api/jobs/my", { cache: "no-store" });
    const data = await response.json().catch(() => ({}));
    if (response.ok) {
      setMyProfile(data.profile || null);
      setMyVacancies(Array.isArray(data.vacancies) ? data.vacancies : []);
    }
  }, []);

  const loadCvFiles = useCallback(async () => {
    const response = await fetch("/api/jobs/cv", { cache: "no-store" });
    const data = await response.json().catch(() => ({}));
    if (response.ok) setCvFiles(Array.isArray(data.items) ? data.items : []);
  }, []);

  const loadApplications = useCallback(async () => {
    const response = await fetch("/api/jobs/applications", { cache: "no-store" });
    const data = await response.json().catch(() => ({}));
    if (response.ok) setApplications(Array.isArray(data.items) ? data.items : []);
  }, []);

  async function manageVacancy(vacancy: MyVacancy, action: "pause" | "resume" | "close" | "fill") {
    const reason = window.prompt("Reason for " + action + " this vacancy (at least five characters):");
    if (reason === null) return;
    if (reason.trim().length < 5) { setError("Enter a reason of at least five characters."); return; }
    setBusy(true); setError(""); setMessage("");
    try {
      const response = await fetch("/api/jobs/my", {
        method: "PATCH", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ vacancyId: vacancy.id, action, reason: reason.trim() })
      });
      const data = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(data.error || "Vacancy could not be updated.");
      setMessage("Vacancy updated: " + data.status + ".");
      await Promise.all([loadMyJobs(), loadJobs(query, locationFilter, employmentFilter)]);
    } catch (error) {
      setError(error instanceof Error ? error.message : "Vacancy could not be updated.");
    } finally { setBusy(false); }
  }

  async function uploadCv(file: File | undefined) {
    if (!file) return;
    setCvUploadBusy(true); setError(""); setMessage("");
    try {
      const form = new FormData();
      form.set("file", file);
      const response = await fetch("/api/jobs/cv", { method: "POST", body: form });
      const data = await response.json().catch(() => ({}));
      if (!response.ok || !data.file?.id) throw new Error(data.error || "CV upload failed.");
      setCvFiles(current => [data.file as CvFile, ...current.filter(item => item.id !== data.file.id)].slice(0, 20));
      setContent(current => ({ ...current, cvFileId: data.file.id }));
      setMessage("CV uploaded to private storage. It is not public; attach it to an application when you choose to.");
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "CV upload failed.");
    } finally { setCvUploadBusy(false); }
  }

  async function submitApplication(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!applyTo) return;
    setApplyBusy(true); setError(""); setMessage("");
    try {
      const response = await fetch("/api/jobs/applications", {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ vacancyId: applyTo.id, coverLetter, ...(selectedCvFileId ? { cvFileId: selectedCvFileId } : {}) })
      });
      const data = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(data.error || "Application could not be submitted.");
      setMessage("Application submitted. The employer has been notified.");
      setApplyTo(null); setCoverLetter(""); setSelectedCvFileId("");
      await loadApplications();
    } catch (reason) { setError(reason instanceof Error ? reason.message : "Application could not be submitted."); }
    finally { setApplyBusy(false); }
  }

  async function updateApplicationStatus(application: Application, status: string) {
    setError("");
    try {
      const response = await fetch("/api/jobs/applications", {
        method: "PATCH", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id: application.id, status })
      });
      const data = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(data.error || "Application status could not be updated.");
      await loadApplications();
    } catch (reason) { setError(reason instanceof Error ? reason.message : "Application status could not be updated."); }
  }

  const loadJobs = useCallback(async (q = "", region = "", type = "") => {
    const params = new URLSearchParams(); if (q) params.set("q", q); if (region) params.set("region", region); if (type) params.set("type", type);
    const response = await fetch("/api/jobs?" + params.toString(), { cache: "no-store" });
    const data = await response.json().catch(() => ({}));
    if (!response.ok) throw new Error(data.error || "Jobs could not be loaded.");
    setJobs(Array.isArray(data.items) ? data.items : []);
  }, []);

  useEffect(() => {
    let active = true;
    Promise.all([loadDrafts(), loadJobs(), loadCandidates(), loadCvFiles(), loadApplications(), loadMyJobs()]).catch(reason => { if (active) setError(reason instanceof Error ? reason.message : "Jobs & Careers could not be loaded."); })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [loadDrafts, loadJobs, loadCandidates, loadCvFiles, loadApplications, loadMyJobs]);

  const seekerDrafts = useMemo(() => drafts.filter(item => item.type === "seeker_profile"), [drafts]);
  const vacancyDrafts = useMemo(() => drafts.filter(item => item.type === "vacancy"), [drafts]);

  async function changeMode(next: Mode) {
    const snapshot = JSON.stringify({ type: mode, content });
    const hasText = [content.title, content.summary, content.description, content.skills, content.qualifications, content.location, content.employerName]
      .some(value => typeof value === "string" && value.trim().length > 0);
    const dirty = hasText && snapshot !== lastSavedSnapshotRef.current;
    if (dirty && signedIn === true) {
      if (!window.confirm("Save your current draft before switching workflows? Choose Cancel to stay here and keep editing.")) return false;
      await saveDraft(false);
      if (lastSavedSnapshotRef.current !== snapshot || JSON.stringify({ type: modeRef.current, content: contentRef.current }) !== snapshot) return false;
    } else if (dirty && !window.confirm("This text has not been saved to your account. Switching workflows will discard it. Continue?")) {
      return false;
    }
    setMode(next);
    setContent(emptyContent(next));
    clientRequestIdRef.current = "";
    lastSavedSnapshotRef.current = "";
    setEditing(null);
    setMessage("");
    setError("");
    return true;
  }

  function updateField(key: string, value: unknown) {
    setContent(current => ({ ...current, [key]: value }));
  }

  function editDraft(draft: Draft) {
    setMode(draft.type);
    const restoredContent = { ...emptyContent(draft.type), ...draft.content };
    setContent(restoredContent);
    lastSavedSnapshotRef.current = JSON.stringify({ type: draft.type, content: restoredContent });
    clientRequestIdRef.current = "";
    setEditing(draft);
    setMessage("Editing private draft. Last server-confirmed save: " + displayDate(draft.lastSavedAt));
    setError("");
    window.scrollTo({ top: 0, behavior: "smooth" });
  }

  const saveDraft = useCallback(async (silent = false) => {
    if (saveInFlightRef.current) return;
    saveInFlightRef.current = true;
    const snapshot = JSON.stringify({ type: mode, content });
    if (!silent) { setBusy(true); setError(""); setMessage(""); }
    else setBusy(true);
    try {
      if (!editing && !clientRequestIdRef.current) clientRequestIdRef.current = crypto.randomUUID();
      const requestBody = { type: mode, content, ...(editing ? { expectedVersion: editing.version } : { clientRequestId: clientRequestIdRef.current }) };
      const response = await fetch(editing ? "/api/jobs/drafts/" + encodeURIComponent(editing.id) : "/api/jobs/drafts", {
        method: editing ? "PATCH" : "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(requestBody)
      });
      const data = await response.json().catch(() => ({}));
      if (!response.ok) {
        if (data.conflict) setError("This draft changed on another device. Reload the saved version before continuing; your current text remains on screen.");
        else setError(data.error || "Draft could not be saved.");
        return;
      }
      const saved = data.item as Draft;
      setEditing(saved);
      lastSavedSnapshotRef.current = snapshot;
      await loadDrafts();
      const savedAt = new Intl.DateTimeFormat("en-GH", { dateStyle: "medium", timeStyle: "short" }).format(new Date(saved.lastSavedAt));
      setMessage((silent ? "Autosaved privately at " : "Draft saved privately at ") + savedAt + ". No payment or publication timer has started.");
      if (!editing) clientRequestIdRef.current = "";
    } catch {
      setError("Could not confirm the save. Your text remains on this screen; retry when your connection is stable.");
    } finally { setBusy(false); saveInFlightRef.current = false; }
  }, [mode, content, editing, loadDrafts]);

  useEffect(() => {
    if (loading || signedIn !== true || busy || cvUploadBusy || applyBusy || saveInFlightRef.current) return;
    const hasContent = [content.title, content.summary, content.description, content.skills, content.qualifications, content.location, content.employerName]
      .some(value => typeof value === "string" && value.trim().length > 0);
    if (!hasContent) return;
    const snapshot = JSON.stringify({ type: mode, content });
    if (snapshot === lastSavedSnapshotRef.current) return;
    const timer = setTimeout(() => { void saveDraft(true); }, 1200);
    return () => clearTimeout(timer);
  }, [mode, content, loading, signedIn, busy, cvUploadBusy, applyBusy, saveDraft]);

  async function deleteDraft(draft: Draft) {
    if (!window.confirm("Delete this private draft permanently?")) return;
    setError(""); setMessage("");
    try {
      const response = await fetch("/api/jobs/drafts/" + encodeURIComponent(draft.id), { method: "DELETE" });
      const data = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(data.error || "Draft could not be deleted.");
      setDrafts(current => current.filter(item => item.id !== draft.id));
      if (editing?.id === draft.id) { setEditing(null); setContent(emptyContent(mode)); lastSavedSnapshotRef.current = ""; clientRequestIdRef.current = ""; }
      setMessage("Draft deleted.");
    } catch (reason) { setError(reason instanceof Error ? reason.message : "Draft could not be deleted."); }
  }

  async function startPayment(type: "seeker_profile" | "hirer_package", renewalTarget?: { profileId?: string; vacancyIds?: string[] }) {
    setBusy(true); setError(""); setMessage("");
    try {
      const payload: Record<string, unknown> = type === "seeker_profile"
        ? renewalTarget?.profileId ? { type, profileId: renewalTarget.profileId } : { type, draftId: editing?.type === "seeker_profile" ? editing.id : "" }
        : renewalTarget?.vacancyIds ? { type, vacancyIds: renewalTarget.vacancyIds } : { type, draftIds: selectedVacancyDraftIds };
      if (type === "seeker_profile" && !("profileId" in payload) && !payload.draftId) {
        setError("Save or open your job-seeker profile draft before continuing to payment.");
        return;
      }
      if (type === "hirer_package" && !("vacancyIds" in payload) && (selectedVacancyDraftIds.length < 1 || selectedVacancyDraftIds.length > 2)) {
        setError("Select one or two saved vacancy drafts for the GH₵50 package.");
        return;
      }
      const response = await fetch("/api/jobs/payments/initialize", {
        method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(payload)
      });
      const data = await response.json().catch(() => ({}));
      if (!response.ok || typeof data.authorizationUrl !== "string") {
        if (typeof data.reference === "string") setPendingReference(data.reference);
        setError(data.error || "Checkout could not be started.");
        return;
      }
      window.location.assign(data.authorizationUrl);
    } catch {
      setError("Checkout could not be started. Your saved drafts remain private; retry when your connection is stable.");
    } finally { setBusy(false); }
  }

  async function verifyPendingPayment() {
    if (!pendingReference) return;
    setBusy(true); setError(""); setMessage("");
    try {
      const response = await fetch("/api/jobs/payments/verify", {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ reference: pendingReference })
      });
      const data = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(data.error || "Payment is not confirmed yet.");
      setPendingReference("");
      setMessage("Payment verified. Your Jobs & Careers records have been activated.");
      await Promise.all([loadDrafts(), loadJobs(), loadCandidates(), loadMyJobs()]);
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "Payment could not be verified. Do not pay again.");
    } finally { setBusy(false); }
  }

  async function searchJobs(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault(); setError("");
    try { if (directoryMode === "candidates") await loadCandidates(query, locationFilter); else await loadJobs(query, locationFilter, employmentFilter); } catch (reason) { setError(reason instanceof Error ? reason.message : "Search failed."); }
  }

  return <main className="jobs-page">
    <div className="jobs-shell">
      <nav className="jobs-breadcrumb"><Link href="/">Kejetia Online Mall</Link><span>/</span><span>Jobs & Careers</span></nav>
      <header className="jobs-hero">
        <div className="jobs-hero-copy">
          <span className="jobs-eyebrow"><BriefcaseBusiness size={15}/> JOBS & CAREERS</span>
          <h1>Find your next opportunity.</h1>
          <p>Discover work across Ghana, create a professional profile, or hire people for your next role—all with your existing Kejetia account.</p>
          <div className="jobs-hero-actions">
            <button type="button" onClick={() => { void changeMode("seeker_profile").then(changed => { if (changed) setDirectoryMode("jobs"); }); }} className="jobs-button jobs-button-primary">Find Jobs</button>
            <button type="button" onClick={() => { void changeMode("vacancy").then(changed => { if (changed) setDirectoryMode("candidates"); }); }} className="jobs-button jobs-button-secondary">Find Candidates</button>
          </div>
        </div>
        <div className="jobs-hero-panel"><ShieldCheck size={22}/><strong>Your drafts stay private</strong><p>Unpaid drafts are saved to your account and are never shown in public job search.</p></div>
      </header>

      <section className="jobs-pricing" aria-label="Jobs and Careers pricing">
        <article><span>Job seeker profile</span><strong>GH₵30</strong><p>60 days after verified payment</p></article>
        <article><span>Hirer vacancy package</span><strong>GH₵50</strong><p>Up to two vacancies for 60 days</p></article>
        <p className="jobs-pricing-note"><Clock3 size={15}/> Seven-day expiry reminder. No grace period after expiry. Manual renewal only for now.</p>
      </section>

      {signedIn === true && (myProfile || myVacancies.length > 0) && <section className="jobs-my-records">
        <div className="jobs-listings-heading"><div><span className="jobs-section-label">YOUR ACCOUNT</span><h2>Active profiles and vacancies</h2><p>Manage your paid 60-day listings. Expired records are not shown in public discovery.</p></div></div>
        <div className="jobs-my-records-grid">
          {myProfile && <article className="jobs-my-record"><div><span className="jobs-job-type">Job-seeker profile</span><h3>{myProfile.title}</h3><p>Status: <strong>{myProfile.status}</strong> · Discoverable: <strong>{myProfile.discoverable ? "Yes" : "No"}</strong></p><p>Expires {displayDate(myProfile.expiresAt || undefined)}</p></div><button className="jobs-button jobs-button-secondary" type="button" disabled={busy} onClick={() => void startPayment("seeker_profile", { profileId: myProfile.id })}>Renew · GH₵30</button></article>}
          {myVacancies.map(vacancy => {
          const deadlineLimitsRenewal = Boolean(vacancy.deadline && vacancy.expiresAt && new Date(vacancy.deadline) <= new Date(vacancy.expiresAt));
          return <article className="jobs-my-record" key={vacancy.id}><div><span className="jobs-job-type">Vacancy</span><h3>{vacancy.title}</h3><p>Status: <strong>{vacancy.status}</strong></p><p>Expires {displayDate(vacancy.expiresAt || undefined)}</p>{vacancy.deadline && <p>Apply by {displayDate(vacancy.deadline)}</p>}<label className="jobs-draft-select"><input type="checkbox" checked={selectedRenewalVacancyIds.includes(vacancy.id)} disabled={vacancy.paymentStatus !== "verified" || !["published", "expired"].includes(vacancy.status) || deadlineLimitsRenewal || (!selectedRenewalVacancyIds.includes(vacancy.id) && selectedRenewalVacancyIds.length >= 2)} onChange={event => setSelectedRenewalVacancyIds(current => event.target.checked ? [...current, vacancy.id].slice(-2) : current.filter(id => id !== vacancy.id))}/> Select to renew</label></div><div className="jobs-vacancy-management">{vacancy.status === "published" && <><button type="button" disabled={busy} onClick={() => void manageVacancy(vacancy,"pause")}>Pause</button><button type="button" disabled={busy} onClick={() => void manageVacancy(vacancy,"close")}>Close</button><button type="button" disabled={busy} onClick={() => void manageVacancy(vacancy,"fill")}>Mark filled</button></>}{vacancy.status === "paused" && <><button type="button" disabled={busy} onClick={() => void manageVacancy(vacancy,"resume")}>Resume</button><button type="button" disabled={busy} onClick={() => void manageVacancy(vacancy,"close")}>Close</button><button type="button" disabled={busy} onClick={() => void manageVacancy(vacancy,"fill")}>Mark filled</button></>}</div></article>;
        })}{myVacancies.length > 0 && <div className="jobs-package-action jobs-renewal-action"><p>{selectedRenewalVacancyIds.length} of 2 vacancies selected to renew</p><button className="jobs-button jobs-button-primary" type="button" disabled={busy || selectedRenewalVacancyIds.length < 1} onClick={() => void startPayment("hirer_package", { vacancyIds: selectedRenewalVacancyIds })}>Renew selected · GH₵50</button><span>One renewal package covers up to two vacancies for another 60 days.</span></div>}
        </div>
      </section>}

      <div className="jobs-workspace-grid">
        <section className="jobs-panel jobs-editor">
          <div className="jobs-panel-heading"><div><span className="jobs-section-label">GET STARTED</span><h2>{mode === "seeker_profile" ? "Create your job-seeker profile" : "Create a vacancy"}</h2></div><FileText size={21}/></div>
          <div className="jobs-mode-switch" role="group" aria-label="Choose Jobs and Careers workflow">
            <button type="button" aria-pressed={mode === "seeker_profile"} className={mode === "seeker_profile" ? "active" : ""} onClick={() => changeMode("seeker_profile")}>Job seeker</button>
            <button type="button" aria-pressed={mode === "vacancy"} className={mode === "vacancy" ? "active" : ""} onClick={() => changeMode("vacancy")}>Hirer</button>
          </div>
          <form onSubmit={event => { event.preventDefault(); void saveDraft(); }}>
            <label>{mode === "seeker_profile" ? "Professional headline" : "Job title"}<input required maxLength={160} value={String(content.title || "")} onChange={event => updateField("title", event.target.value)} placeholder={mode === "seeker_profile" ? "e.g. Registered Nurse seeking clinical roles" : "e.g. Customer Service Officer"}/></label>
            {mode === "vacancy" && <label>Employer or organisation<input required maxLength={160} value={String(content.employerName || "")} onChange={event => updateField("employerName", event.target.value)} placeholder="Company or organisation name"/></label>}
            <label>Location in Ghana<input maxLength={100} value={String(content.location || "")} onChange={event => updateField("location", event.target.value)} placeholder="e.g. Kumasi, Ashanti Region"/></label>
            {mode === "vacancy" && <div className="jobs-form-row">
              <label>Employment type<select value={String(content.employmentType || "full-time")} onChange={event => updateField("employmentType", event.target.value)}><option value="full-time">Full-time</option><option value="part-time">Part-time</option><option value="contract">Contract</option><option value="temporary">Temporary</option><option value="internship">Internship</option><option value="volunteer">Volunteer</option></select></label>
              <label>Work arrangement<select value={String(content.workplaceArrangement || "on-site")} onChange={event => updateField("workplaceArrangement", event.target.value)}><option value="on-site">On-site</option><option value="hybrid">Hybrid</option><option value="remote">Remote</option></select></label>
            </div>}
            <label>{mode === "seeker_profile" ? "Professional summary" : "Job description"}<textarea required rows={5} maxLength={12000} value={String(content.summary || content.description || "")} onChange={event => updateField(mode === "seeker_profile" ? "summary" : "description", event.target.value)} placeholder={mode === "seeker_profile" ? "Summarise your experience, strengths and career goals." : "Describe the role, responsibilities and what success looks like."}/></label>
            <label>Skills (separate with commas)<input value={Array.isArray(content.skills) ? content.skills.join(", ") : String(content.skills || "")} onChange={event => updateField("skills", event.target.value)} placeholder="e.g. communication, Excel, customer service"/></label>
            {mode === "seeker_profile" ? <>
              <label>Qualifications<textarea rows={2} value={String(content.qualifications || "")} onChange={event => updateField("qualifications", event.target.value)} placeholder="Professional registration, certifications or qualifications"/></label>
              <label>Experience<textarea rows={3} value={String(content.experience || "")} onChange={event => updateField("experience", event.target.value)} placeholder="Relevant roles, responsibilities and years of experience"/></label>
              <label>Education<textarea rows={2} value={String(content.education || "")} onChange={event => updateField("education", event.target.value)} placeholder="Institutions, qualifications and graduation years"/></label>
              <label>Preferred employment types<input value={Array.isArray(content.employmentTypes) ? content.employmentTypes.join(", ") : String(content.employmentTypes || "")} onChange={event => updateField("employmentTypes", event.target.value)} placeholder="Full-time, contract, internship"/></label>
              <label>Availability<input value={String(content.availability || "")} onChange={event => updateField("availability", event.target.value)} placeholder="e.g. Available immediately"/></label>
              <label>Salary expectation (optional)<input value={String(content.salaryExpectation || "")} onChange={event => updateField("salaryExpectation", event.target.value)} placeholder="e.g. Negotiable"/></label>
              <label>Portfolio URL (optional)<input type="url" value={String(content.portfolioUrl || "")} onChange={event => updateField("portfolioUrl", event.target.value)} placeholder="https://"/></label>
            </> : <>
              <label>Required qualifications<textarea rows={2} value={String(content.qualifications || "")} onChange={event => updateField("qualifications", event.target.value)} placeholder="Minimum education, certifications and requirements"/></label>
              <label>Required experience<textarea rows={2} value={String(content.experience || "")} onChange={event => updateField("experience", event.target.value)} placeholder="Experience needed for this role"/></label>
              <label>Responsibilities / duties<textarea rows={3} value={String(content.duties || "")} onChange={event => updateField("duties", event.target.value)} placeholder="Key duties and responsibilities"/></label>
              <div className="jobs-form-row">
                <label>Salary disclosure<select value={String(content.salaryDisclosure || "not_disclosed")} onChange={event => updateField("salaryDisclosure", event.target.value)}><option value="not_disclosed">Salary not disclosed</option><option value="range">Salary range</option><option value="exact">Exact salary</option></select></label>
                <label>Application deadline<input type="date" value={String(content.deadline || "")} onChange={event => updateField("deadline", event.target.value)}/></label>
              </div>
              {content.salaryDisclosure === "range" && <div className="jobs-form-row"><label>Minimum salary (GH₵)<input type="number" min="0" max="100000000" value={String(content.salaryMin ?? "")} onChange={event => updateField("salaryMin", event.target.value === "" ? "" : Number(event.target.value))}/></label><label>Maximum salary (GH₵)<input type="number" min="0" max="100000000" value={String(content.salaryMax ?? "")} onChange={event => updateField("salaryMax", event.target.value === "" ? "" : Number(event.target.value))}/></label></div>}
              {content.salaryDisclosure === "exact" && <label>Exact salary (GH₵)<input type="number" min="0" max="100000000" value={String(content.salaryMin ?? "")} onChange={event => updateField("salaryMin", event.target.value === "" ? "" : Number(event.target.value))}/></label>}
              <label>Benefits (optional)<textarea rows={2} value={String(content.benefits || "")} onChange={event => updateField("benefits", event.target.value)} placeholder="Benefits, allowances or other compensation"/></label>
              <div className="jobs-form-row"><label>Working hours (optional)<input value={String(content.hours || "")} onChange={event => updateField("hours", event.target.value)} placeholder="e.g. 40 hours/week"/></label><label>Contract type (optional)<input value={String(content.contractType || "")} onChange={event => updateField("contractType", event.target.value)} placeholder="e.g. 12-month contract"/></label></div>
            </>}
            {mode === "seeker_profile" && <label className="jobs-checkbox"><input type="checkbox" checked={content.discoverable === true} onChange={event => updateField("discoverable", event.target.checked)}/> Allow hirers to discover my profile after I activate it.</label>}
            {mode === "seeker_profile" && <div className="jobs-cv-upload"><label>Private CV (optional)<input type="file" accept=".pdf,.docx,application/pdf,application/vnd.openxmlformats-officedocument.wordprocessingml.document" disabled={cvUploadBusy} onChange={event => { const file = event.currentTarget.files?.[0]; event.currentTarget.value = ""; void uploadCv(file); }}/></label><p>{cvUploadBusy ? "Uploading securely…" : content.cvFileId ? "A private CV is attached to this draft." : "PDF or DOCX, up to 10 MB. The file is private until you attach it to an application."}</p>{cvFiles.length > 0 && <label>CV to associate with this profile<select value={String(content.cvFileId || "")} onChange={event => updateField("cvFileId", event.target.value)}><option value="">Do not attach a CV to this profile</option>{cvFiles.map(file => <option value={file.id} key={file.id}>{file.fileName}</option>)}</select></label>}</div>}
            {mode === "vacancy" && <fieldset className="jobs-app-methods"><legend>How should candidates apply?</legend>
              {(["kejetia", "direct", "external"] as const).map(method => <label key={method}><input type="checkbox" checked={Array.isArray(content.applicationMethods) && content.applicationMethods.includes(method)} onChange={event => updateField("applicationMethods", event.target.checked ? [...new Set([...(Array.isArray(content.applicationMethods) ? content.applicationMethods : []), method])] : (Array.isArray(content.applicationMethods) ? content.applicationMethods.filter(item => item !== method) : []))}/>{method === "kejetia" ? "Apply on Kejetia" : method === "direct" ? "Contact the employer directly" : "External application link"}</label>)}
              {Array.isArray(content.applicationMethods) && content.applicationMethods.includes("external") && <label>External application URL<input type="url" value={String(content.applicationUrl || "")} onChange={event => updateField("applicationUrl", event.target.value)} placeholder="https://"/></label>}
              {Array.isArray(content.applicationMethods) && content.applicationMethods.includes("direct") && <label>Application email<input type="email" value={String(content.applicationEmail || "")} onChange={event => updateField("applicationEmail", event.target.value)} placeholder="recruitment@example.com"/></label>}{Array.isArray(content.applicationMethods) && content.applicationMethods.includes("direct") && <label>Application phone (optional)<input type="tel" value={String(content.applicationPhone || "")} onChange={event => updateField("applicationPhone", event.target.value)} placeholder="Employer contact number"/></label>}{Array.isArray(content.applicationMethods) && content.applicationMethods.includes("direct") && <label className="jobs-checkbox"><input type="checkbox" checked={content.showApplicationContact === true} onChange={event => updateField("showApplicationContact", event.target.checked)}/> Show these contact details publicly on this vacancy.</label>}
            </fieldset>}
            <div className="jobs-editor-actions"><button className="jobs-button jobs-button-primary" type="submit" disabled={busy}>{busy ? "Saving…" : editing ? "Save changes" : "Save draft"}</button>{editing && mode === "seeker_profile" && <button className="jobs-button jobs-button-secondary" type="button" disabled={busy} onClick={() => void startPayment("seeker_profile")}>Activate · GH₵30</button>}{editing && <button className="jobs-button jobs-button-secondary" type="button" onClick={() => { setEditing(null); setContent(emptyContent(mode)); setMessage(""); setError(""); }}>New draft</button>}</div>
            <p className="jobs-small-note">Drafts are free, private, editable, and resumable. Saving does not submit, publish, or start the 60-day period.</p>
          </form>
          {error && <p className="jobs-alert jobs-alert-error" role="alert">{error}</p>}{pendingReference && <button className="jobs-button jobs-button-secondary" type="button" disabled={busy} onClick={() => void verifyPendingPayment()}>Verify existing payment</button>}
          {message && <p className="jobs-alert jobs-alert-success" role="status">{message}</p>}
        </section>

        <aside className="jobs-side-column">
          <section className="jobs-panel">
            <div className="jobs-panel-heading"><div><span className="jobs-section-label">YOUR WORK</span><h2>Private drafts</h2></div><FileText size={20}/></div>
            {loading ? <p className="jobs-empty">Loading your drafts…</p> : signedIn === false ? <p className="jobs-empty">Sign in to save and resume private drafts.</p> : drafts.length === 0 ? <p className="jobs-empty">Your saved drafts will appear here. They are not public.</p> : <div className="jobs-draft-list">
              {[...seekerDrafts, ...vacancyDrafts].map(draft => <article className="jobs-draft" key={draft.id}><div className="jobs-draft-main">{draft.type === "vacancy" && <label className="jobs-draft-select"><input type="checkbox" checked={selectedVacancyDraftIds.includes(draft.id)} disabled={!selectedVacancyDraftIds.includes(draft.id) && selectedVacancyDraftIds.length >= 2} onChange={event => setSelectedVacancyDraftIds(current => event.target.checked ? [...current, draft.id].slice(-2) : current.filter(id => id !== draft.id))} aria-label={"Select " + String(draft.content.title || "vacancy") + " for package"}/><span>Select for package</span></label>}<strong>{String(draft.content.title || (draft.type === "vacancy" ? "Untitled vacancy" : "Untitled profile"))}</strong><span>{draft.type === "vacancy" ? "Vacancy draft" : "Job-seeker profile"} · Saved {displayDate(draft.lastSavedAt)}</span></div><div className="jobs-draft-actions"><button type="button" onClick={() => editDraft(draft)}>Continue</button><button type="button" aria-label="Delete draft" onClick={() => void deleteDraft(draft)}><Trash2 size={15}/></button></div></article>)}
              {vacancyDrafts.length > 0 && <div className="jobs-package-action"><p>{selectedVacancyDraftIds.length} of 2 vacancies selected</p><button className="jobs-button jobs-button-primary" type="button" disabled={busy || selectedVacancyDraftIds.length < 1} onClick={() => void startPayment("hirer_package")}>Review & Pay · GH₵50</button><span>One package covers up to two selected vacancies.</span></div>}
            </div>}
          </section>
          <section className="jobs-panel jobs-candidate-note"><Building2 size={21}/><h3>Hiring for up to two roles?</h3><p>The GH₵50 package covers up to two vacancies. You can draft both before submitting and paying. A third vacancy requires a new package.</p></section>
        </aside>
      </div>

      <section className="jobs-listings">
        <div className="jobs-listings-heading"><div><span className="jobs-section-label">OPPORTUNITIES</span><h2>{directoryMode === "jobs" ? "Explore published jobs" : "Find candidates"}</h2><p>{directoryMode === "jobs" ? "Only verified, published and unexpired vacancies appear here." : "Only job seekers who opted into discovery and have an active paid profile appear here."}</p></div></div>
        <form className="jobs-search" onSubmit={searchJobs}><Search size={19}/><input value={query} onChange={event => setQuery(event.target.value)} placeholder={directoryMode === "jobs" ? "Search job titles or skills" : "Search candidate skills or qualifications"} aria-label="Search Jobs and Careers"/><input className="jobs-filter-input" value={locationFilter} onChange={event => setLocationFilter(event.target.value)} placeholder="Location / region" aria-label="Filter by location or region"/>{directoryMode === "jobs" && <select className="jobs-filter-select" value={employmentFilter} onChange={event => setEmploymentFilter(event.target.value)} aria-label="Filter by employment type"><option value="">All job types</option><option value="full-time">Full-time</option><option value="part-time">Part-time</option><option value="contract">Contract</option><option value="temporary">Temporary</option><option value="internship">Internship</option><option value="volunteer">Volunteer</option></select>}<button type="submit">Search</button></form>
        {directoryMode === "jobs" ? (jobs.length === 0 ? <div className="jobs-no-results"><BriefcaseBusiness size={25}/><strong>No published vacancies found</strong><p>Try another search, or save a vacancy draft if you are hiring.</p></div> : <div className="jobs-vacancy-grid">{jobs.map(job => <article className="jobs-vacancy-card" key={job.id}><span className="jobs-job-type">{String(job.employmentType || "Opportunity").replaceAll("-", " ")}</span><h3>{job.title}</h3><p className="jobs-employer">{job.employerName || "Employer"}</p><p className="jobs-location"><MapPin size={15}/>{job.location || "Ghana"}</p><p className="jobs-description">{job.description || "See the vacancy details for more information."}</p>{job.salaryDisclosure === "range" && typeof job.salaryMin === "number" && typeof job.salaryMax === "number" && <p className="jobs-candidate-detail"><strong>Salary range</strong>GH₵{job.salaryMin.toLocaleString("en-GH")} – GH₵{job.salaryMax.toLocaleString("en-GH")}</p>}{job.salaryDisclosure === "exact" && typeof job.salaryMin === "number" && <p className="jobs-candidate-detail"><strong>Salary</strong>GH₵{job.salaryMin.toLocaleString("en-GH")}</p>}{job.duties && <p className="jobs-candidate-detail"><strong>Responsibilities</strong>{job.duties}</p>}{job.qualifications && <p className="jobs-candidate-detail"><strong>Qualifications</strong>{job.qualifications}</p>}{job.experience && <p className="jobs-candidate-detail"><strong>Experience</strong>{job.experience}</p>}{job.benefits && <p className="jobs-candidate-detail"><strong>Benefits</strong>{job.benefits}</p>}{job.hours && <p className="jobs-candidate-detail"><strong>Hours</strong>{job.hours}</p>}{job.contractType && <p className="jobs-candidate-detail"><strong>Contract</strong>{job.contractType}</p>}<div className="jobs-card-footer"><span>Published {displayDate(job.publishedAt)}</span><span>Expires {displayDate(job.expiresAt)}</span>{job.deadline && <span>Apply by {displayDate(job.deadline)}</span>}</div>{job.applicationsClosed && <span className="jobs-workplace">Applications closed</span>}{job.workplaceArrangement && <span className="jobs-workplace">{job.workplaceArrangement}</span>}{Array.isArray(job.applicationMethods) && job.applicationMethods.includes("kejetia") && <button type="button" className="jobs-button jobs-button-primary jobs-apply-button" onClick={() => { setApplyTo(job); setCoverLetter(""); setSelectedCvFileId(""); setError(""); }}>Apply on Kejetia</button>}{Array.isArray(job.applicationMethods) && job.applicationMethods.includes("external") && typeof job.applicationUrl === "string" && <a className="jobs-external-apply" href={job.applicationUrl} target="_blank" rel="noreferrer">Apply externally (leaves Kejetia)</a>}{Array.isArray(job.applicationMethods) && job.applicationMethods.includes("direct") && (job.applicationEmail || job.applicationPhone) && <div className="jobs-direct-contact"><strong>Contact employer directly</strong>{job.applicationEmail && <a href={"mailto:" + job.applicationEmail}>{job.applicationEmail}</a>}{job.applicationPhone && <a href={"tel:" + job.applicationPhone}>{job.applicationPhone}</a>}</div>}</article>)}</div>) : (candidates.length === 0 ? <div className="jobs-no-results"><ShieldCheck size={25}/><strong>No discoverable candidate profiles found</strong><p>Try another search. Candidates appear only while their paid profile is active and they have opted into discovery.</p></div> : <div className="jobs-candidate-grid">{candidates.map(candidate => <article className="jobs-candidate-card" key={candidate.id}><span className="jobs-job-type">Discoverable profile</span><h3>{candidate.title}</h3><p className="jobs-employer">{candidate.displayName}</p><p className="jobs-location"><MapPin size={15}/>{candidate.location || "Ghana"}</p><p className="jobs-description">{candidate.summary}</p>{candidate.skills.length > 0 && <div className="jobs-candidate-skills">{candidate.skills.map(skill => <span key={skill}>{skill}</span>)}</div>}{candidate.employmentTypes.length > 0 && <p className="jobs-candidate-detail"><strong>Preferred employment</strong>{candidate.employmentTypes.join(", ")}</p>}{candidate.availability && <p className="jobs-candidate-detail"><strong>Availability</strong>{candidate.availability}</p>}{candidate.qualifications && <p className="jobs-candidate-detail"><strong>Qualifications</strong>{candidate.qualifications}</p>}{candidate.experience && <p className="jobs-candidate-detail"><strong>Experience</strong>{candidate.experience}</p>}{candidate.education && <p className="jobs-candidate-detail"><strong>Education</strong>{candidate.education}</p>}<div className="jobs-card-footer"><span>Profile active until {displayDate(candidate.expiresAt || undefined)}</span></div></article>)}</div>)}
      </section>

      {applications.length > 0 && <section className="jobs-applications">
        <div className="jobs-listings-heading"><div><span className="jobs-section-label">APPLICATION TRACKER</span><h2>Your applications & inbox</h2><p>Application details are private to you and the relevant employer.</p></div></div>
        <div className="jobs-application-grid">{applications.map(application => <article className="jobs-application-card" key={application.id}>
          <div><span className="jobs-job-type">{application.perspective === "applicant" ? "Your application" : "Employer inbox"}</span><h3>{application.vacancyTitle}</h3><p>{application.perspective === "applicant" ? application.employerName : application.applicantName}</p></div>
          <span className={"jobs-application-status status-" + application.status}>{application.status.replaceAll("_", " ")}</span>
          {application.coverLetter && <p className="jobs-application-letter">{application.coverLetter}</p>}
          {application.perspective === "employer" && application.cvFileId && <a className="jobs-external-apply" href={"/api/jobs/cv/" + encodeURIComponent(application.cvFileId)}>Download candidate CV (private)</a>}
          {application.perspective === "employer" && !["withdrawn", "unsuccessful", "offer"].includes(application.status) && <label className="jobs-status-control">Update status<select value={application.status} onChange={event => void updateApplicationStatus(application, event.target.value)}><option value="submitted">Submitted</option><option value="viewed">Viewed</option><option value="shortlisted">Shortlisted</option><option value="interview">Interview</option><option value="offer">Offer</option><option value="unsuccessful">Unsuccessful</option></select></label>}{application.perspective === "applicant" && !["withdrawn", "unsuccessful", "offer"].includes(application.status) && <button className="jobs-button jobs-button-secondary" type="button" onClick={() => { if (window.confirm("Withdraw this application?")) void updateApplicationStatus(application, "withdrawn"); }}>Withdraw application</button>}
          <p className="jobs-application-date">Updated {displayDate(application.updatedAt || application.createdAt)}</p>
        </article>)}</div>
      </section>}

      {applyTo && <div className="jobs-modal-backdrop" role="presentation" onMouseDown={event => { if (event.target === event.currentTarget) setApplyTo(null); }}>
        <section className="jobs-apply-modal" role="dialog" aria-modal="true" aria-labelledby="jobs-apply-title">
          <button type="button" className="jobs-modal-close" onClick={() => setApplyTo(null)} aria-label="Close application form">×</button>
          <span className="jobs-section-label">BUILT-IN APPLICATION</span><h2 id="jobs-apply-title">Apply for {applyTo.title}</h2><p className="jobs-apply-employer">{applyTo.employerName || "Employer"} · {applyTo.location || "Ghana"}</p>
          <form onSubmit={submitApplication}>
            <label>Cover letter (optional)<textarea rows={5} maxLength={5000} value={coverLetter} onChange={event => setCoverLetter(event.target.value)} placeholder="Briefly explain why you are a good fit."/></label>
            <label>Attach a private CV (optional)<select value={selectedCvFileId} onChange={event => setSelectedCvFileId(event.target.value)}><option value="">Apply without a CV</option>{cvFiles.map(file => <option value={file.id} key={file.id}>{file.fileName}</option>)}</select></label>
            <p className="jobs-small-note">The employer can access an attached CV only for this application. Your CV is not publicly listed.</p>
            <div className="jobs-editor-actions"><button className="jobs-button jobs-button-primary" type="submit" disabled={applyBusy}>{applyBusy ? "Submitting…" : "Submit application"}</button><button className="jobs-button jobs-button-secondary" type="button" onClick={() => setApplyTo(null)}>Cancel</button></div>
          </form>
        </section>
      </div>}
    </div>
  </main>;
}
