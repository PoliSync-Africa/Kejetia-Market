"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import JobApplicationForm from "./JobApplicationForm";
import JobSearchAssistant from "./JobSearchAssistant";
import JobCandidateSearch from "./JobCandidateSearch";
import WorkspaceMenuContent from "@/components/WorkspaceMenuContent";
import WorkspaceMenuHeader from "@/components/WorkspaceMenuHeader";
import MarketplaceHeader from "@/components/MarketplaceHeader";
import MarketplaceFooter from "@/components/MarketplaceFooter";
import MarketplaceSupportMenu from "@/components/MarketplaceSupportMenu";
import MobileServicesFooter from "@/components/mobile/MobileServicesFooter";
import MobileBottomNav from "@/components/mobile/MobileBottomNav";
import MarketplaceMessagesLink from "@/components/MarketplaceMessagesLink";
import { useMarketplaceSession } from "@/hooks/useMarketplaceSession";
import MarketplaceAnnouncementMarquee from "@/components/MarketplaceAnnouncementMarquee";
import MarketplaceAnnouncementPanel from "@/components/MarketplaceAnnouncementPanel";
import Link from "next/link";
import Image from "next/image";
import { Bell, BriefcaseBusiness, Building2, ChevronDown, FileText, Globe2, Headphones, MapPin, Menu, MessageCircle, Mic, Plus, Search, ShieldCheck, SlidersHorizontal, Sparkles, Trash2, UserRound, Volume2 } from "lucide-react";
import { GHANA_DISTRICTS_BY_REGION } from "../../lib/ghana-districts";
import "./jobs.css";
import "./jobs-modern.css";
import "../marketplace-header-frame.css";

type Draft = { id: string; type: "seeker_profile" | "vacancy"; content: Record<string, unknown>; version: number; lastSavedAt: string; createdAt: string };
type Vacancy = { id: string; title: string; employerName?: string; location?: string; employmentType?: string; workplaceArrangement?: string; salaryMin?: number; salaryMax?: number; salaryDisclosure?: string; description?: string; skills?: string[]; applicationMethods?: string[]; applicationEmail?: string; applicationPhone?: string; applicationUrl?: string; publishedAt?: string; expiresAt?: string };
type Mode = "seeker_profile" | "vacancy";
type SpeechResultEvent = { results: ArrayLike<ArrayLike<{ transcript: string }>> };
type BrowserSpeechRecognition = {
  lang: string;
  interimResults: boolean;
  maxAlternatives: number;
  onresult: ((event: SpeechResultEvent) => void) | null;
  onerror: (() => void) | null;
  start: () => void;
};
type SpeechWindow = Window & {
  SpeechRecognition?: new () => BrowserSpeechRecognition;
  webkitSpeechRecognition?: new () => BrowserSpeechRecognition;
};
type MyProfile = { id: string; content: Record<string, unknown>; status: string; paymentStatus: string; discoverable: boolean; expiresAt: string | null };
type MyVacancy = { id: string; title: string; employerName: string; location: string; description: string; skills: string[]; qualifications: string; experience: string; applicationMethods: string[]; applicationEmail: string; applicationPhone: string; applicationUrl: string; employmentType: string; workplaceArrangement: string; salaryMin?: number; salaryMax?: number; salaryDisclosure?: string; status: string; paymentStatus: string; official: boolean; publishedAt: string | null; expiresAt: string | null; applicationsCount: number };
type MyApplication = { id: string; status: string; coverLetter: string; applicantContact?: { name?: string; email?: string | null; phone?: string | null }; applicantProfile: Record<string, unknown>; createdAt: string | null };
type MyAppliedJob = { id: string; vacancyId: string; title: string; employerName: string; location: string; vacancyStatus: string; status: string; createdAt: string | null; updatedAt: string | null };

const emptyContent = (mode: Mode) => mode === "seeker_profile"
  ? { title: "", summary: "", skills: "", qualifications: "", experience: "", education: "", location: "", employmentTypes: "", availability: "", discoverable: false }
  : { title: "", employerName: "", employerDescription: "", location: "", workplaceArrangement: "on-site", employmentType: "full-time", description: "", duties: "", skills: "", qualifications: "", experience: "", salaryMin: "", salaryMax: "", salaryDisclosure: "not_disclosed", applicationMethods: ["kejetia"], applicationEmail: "", applicationPhone: "", applicationUrl: "" };

function displayDate(value?: string | null) {
  if (!value) return "Not available";
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? "Not available" : new Intl.DateTimeFormat("en-GH", { dateStyle: "medium" }).format(date);
}

const JOB_CATEGORIES = ["Healthcare & Nursing", "IT & Technology", "Education & Training", "Finance & Accounting", "Sales & Marketing", "Engineering & Construction", "Hospitality & Tourism", "Administration & HR", "NGO & Community", "Other"] as const;
function inferJobCategory(job: Vacancy): string {
  const text = [job.title, job.description, job.employerName, ...(job.skills || [])].filter(Boolean).join(" ").toLowerCase();
  const groups: Array<[string, RegExp]> = [
    ["Healthcare & Nursing", /\b(nurs|doctor|health|clinic|hospital|medical|pharmac|midwi|caregiver|dentist|laboratory)\w*/],
    ["IT & Technology", /\b(software|developer|programmer|technology|it|data analyst|cybersecurity|cloud|network engineer|web design|ux|ui)\w*/],
    ["Education & Training", /\b(teacher|education|tutor|lecturer|school|training|academic|instructor)\w*/],
    ["Finance & Accounting", /\b(accountant|accounting|finance|banking|audit|auditor|bookkeep|investment|payroll)\w*/],
    ["Sales & Marketing", /\b(sales|marketing|social media|customer service|business development|brand|communications|public relations)\w*/],
    ["Engineering & Construction", /\b(engineer|engineering|construction|civil works|electrician|mechanic|technician|architect|plumb)\w*/],
    ["Hospitality & Tourism", /\b(hotel|tourism|chef|restaurant|hospitality|travel|catering|housekeep)\w*/],
    ["Administration & HR", /\b(administrator|administration|human resources|hr|office manager|secretary|operations|receptionist)\w*/],
    ["NGO & Community", /\b(ngo|nonprofit|non-profit|community|social work|development officer|humanitarian|outreach)\w*/]
  ];
  return groups.find(([, pattern]) => pattern.test(text))?.[0] || "Other";
}

export default function JobsPage() {
  const [mode, setMode] = useState<Mode>("seeker_profile");
  const [workflowStarted, setWorkflowStarted] = useState(false);
  const [formStep, setFormStep] = useState(0);
  const [postChooserOpen, setPostChooserOpen] = useState(false);
  const [activeWorkspace, setActiveWorkspace] = useState<"none" | "work" | "account">("none");
  const [headerPopover, setHeaderPopover] = useState<"workspace" | "filter" | "language" | "support" | "notifications" | "messages" | "profile" | null>(null);
  const [mobileLayout, setMobileLayout] = useState(false);
  useEffect(() => {
    const media = window.matchMedia("(max-width: 760px)");
    const sync = () => setMobileLayout(media.matches);
    sync();
    media.addEventListener("change", sync);
    return () => media.removeEventListener("change", sync);
  }, []);
  const [headerLanguage, setHeaderLanguage] = useState<"en" | "tw" | "fr">("en");
  useEffect(() => { try { const saved = window.localStorage.getItem("kejetia-language"); if (saved === "en" || saved === "tw" || saved === "fr") setHeaderLanguage(saved); } catch {} }, []);
  function toggleHeaderPopover(name: NonNullable<typeof headerPopover>) { setHeaderPopover(current => current === name ? null : name); }
  function chooseHeaderLanguage(next: "en" | "tw" | "fr") { setHeaderLanguage(next); try { window.localStorage.setItem("kejetia-language", next); } catch {} document.documentElement.lang = next === "tw" ? "tw-GH" : next; window.dispatchEvent(new CustomEvent("kejetia:language-change", { detail: next })); setHeaderPopover(null); }
  useEffect(() => {
    if (!headerPopover) return;
    const closeOutside = (event: PointerEvent) => {
      if (event.target instanceof Element && !event.target.closest(".jobs-header-action-wrap, .jobs-header-menu-wrap, .jobs-header-filter-wrap, .jobs-header-icon-action, .jobs-profile-action, .jobs-header-popover")) setHeaderPopover(null);
    };
    const closeOnEscape = (event: KeyboardEvent) => { if (event.key === "Escape") setHeaderPopover(null); };
    document.addEventListener("pointerdown", closeOutside);
    document.addEventListener("keydown", closeOnEscape);
    return () => { document.removeEventListener("pointerdown", closeOutside); document.removeEventListener("keydown", closeOnEscape); };
  }, [headerPopover]);
  const [listingTab, setListingTab] = useState<"all" | "full-time" | "part-time" | "remote" | "internship" | "contract" | "freelance">("all");
  const [content, setContent] = useState<Record<string, unknown>>(emptyContent("seeker_profile"));
  const [drafts, setDrafts] = useState<Draft[]>([]);
  const [jobs, setJobs] = useState<Vacancy[]>([]);
  const [myProfile, setMyProfile] = useState<MyProfile | null>(null);
  const [myVacancies, setMyVacancies] = useState<MyVacancy[]>([]);
  const [myApplications, setMyApplications] = useState<MyApplication[]>([]);
  const [appliedJobs, setAppliedJobs] = useState<MyAppliedJob[]>([]);
  const [selectedMyVacancy, setSelectedMyVacancy] = useState<MyVacancy | null>(null);
  const [query, setQuery] = useState("");
  const [locationFilter, setLocationFilter] = useState("");
  const [regionFilter, setRegionFilter] = useState("all");
  const [districtFilter, setDistrictFilter] = useState("all");
  const [categoryFilter, setCategoryFilter] = useState("all");
  const [salaryMinFilter, setSalaryMinFilter] = useState("");
  const [salaryMaxFilter, setSalaryMaxFilter] = useState("");
  const [employmentTypeFilter, setEmploymentTypeFilter] = useState("all");
  const [workplaceFilter, setWorkplaceFilter] = useState("all");

  const districtOptions = useMemo(() => regionFilter === "all"
    ? Object.values(GHANA_DISTRICTS_BY_REGION).flat().sort((a, b) => a.localeCompare(b))
    : [...(GHANA_DISTRICTS_BY_REGION[regionFilter] || [])].sort((a, b) => a.localeCompare(b)),
  [regionFilter]);

  const visibleJobs = useMemo(() => {
    let results = [...jobs];
    const normalizeFilterValue = (value: unknown) => String(value || "").trim().toLowerCase().replace(/[\s_]+/g, "-");
    if (listingTab === "remote") {
      results = results.filter(job => ["remote", "fully-remote"].includes(normalizeFilterValue(job.workplaceArrangement)));
    } else if (listingTab !== "all") {
      results = results.filter(job => {
        const type = normalizeFilterValue(job.employmentType);
        return listingTab === "full-time" ? type === "full-time" || type === "fulltime" : type === listingTab;
      });
    }
    const normalizedLocation = locationFilter.trim().toLowerCase();
    if (normalizedLocation) results = results.filter(job => String(job.location || "").toLowerCase().includes(normalizedLocation));
    if (regionFilter !== "all" && districtFilter === "all") results = results.filter(job => String(job.location || "").toLowerCase().includes(regionFilter.toLowerCase()));
    if (districtFilter !== "all") { const districtName = districtFilter.toLowerCase().replace(/\s+(metropolitan|municipal|district)$/, ""); results = results.filter(job => String(job.location || "").toLowerCase().includes(districtName)); }
    if (categoryFilter !== "all") results = results.filter(job => inferJobCategory(job) === categoryFilter);
    const minimumSalary = salaryMinFilter.trim() === "" ? null : Number(salaryMinFilter);
    const maximumSalary = salaryMaxFilter.trim() === "" ? null : Number(salaryMaxFilter);
    if (minimumSalary !== null) results = results.filter(job => job.salaryDisclosure !== "not_disclosed" && Number.isFinite(Number(job.salaryMax ?? job.salaryMin)) && Number(job.salaryMax ?? job.salaryMin) >= minimumSalary);
    if (maximumSalary !== null) results = results.filter(job => job.salaryDisclosure !== "not_disclosed" && Number.isFinite(Number(job.salaryMin ?? job.salaryMax)) && Number(job.salaryMin ?? job.salaryMax) <= maximumSalary);
    if (employmentTypeFilter !== "all") {
      results = results.filter(job => {
        const type = normalizeFilterValue(job.employmentType);
        if (employmentTypeFilter === "full-time") return type === "full-time" || type === "fulltime";
        return type === employmentTypeFilter;
      });
    }
    if (workplaceFilter !== "all") {
      results = results.filter(job => {
        const arrangement = normalizeFilterValue(job.workplaceArrangement);
        if (workplaceFilter === "remote") return arrangement === "remote" || arrangement === "fully-remote";
        if (workplaceFilter === "on-site") return arrangement === "on-site" || arrangement === "onsite" || arrangement === "office-based";
        return arrangement === workplaceFilter;
      });
    }
    return results;
  }, [jobs, listingTab, locationFilter, regionFilter, districtFilter, categoryFilter, salaryMinFilter, salaryMaxFilter, employmentTypeFilter, workplaceFilter]);

  useEffect(() => {
    if (!postChooserOpen) return;
    const dialog = document.querySelector<HTMLElement>(".jobs-post-dialog");
    const previousFocus = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    const getFocusable = () => Array.from(dialog?.querySelectorAll<HTMLElement>(
      'button:not([disabled]), a[href], input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])'
    ) ?? []);
    getFocusable()[0]?.focus();

    function handleDialogKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") {
        event.preventDefault();
        setPostChooserOpen(false);
        return;
      }
      if (event.key !== "Tab") return;
      const focusable = getFocusable();
      if (focusable.length === 0) {
        event.preventDefault();
        dialog?.focus();
        return;
      }
      const first = focusable[0];
      const last = focusable[focusable.length - 1];
      if (event.shiftKey && document.activeElement === first) {
        event.preventDefault();
        last.focus();
      } else if (!event.shiftKey && document.activeElement === last) {
        event.preventDefault();
        first.focus();
      }
    }

    document.addEventListener("keydown", handleDialogKeyDown);
    return () => {
      document.removeEventListener("keydown", handleDialogKeyDown);
      previousFocus?.focus();
    };
  }, [postChooserOpen]);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [loading, setLoading] = useState(true);
  const [editing, setEditing] = useState<Draft | null>(null);
  const { isAuthenticated, loading: sessionLoading } = useMarketplaceSession();
  const signedIn: boolean | null = sessionLoading ? null : isAuthenticated;
  const [cvBusy, setCvBusy] = useState(false);
  const [renewalStatus, setRenewalStatus] = useState<{ profile: { exists: boolean; enabled: boolean; status: string; expiresAt: string | null }; vacancies: { count: number; enabledCount: number; expiresAt: string | null } } | null>(null);
  const [autoSaving, setAutoSaving] = useState(false);
  const [dirty, setDirty] = useState(false);
  const editGeneration = useRef(0);
  const autoSaveRequestId = useRef<string | null>(null);
  const [selectedVacancyDraftIds, setSelectedVacancyDraftIds] = useState<string[]>([]);

  const loadAppliedJobs = useCallback(async () => {
    try {
      const response = await fetch("/api/jobs/applied", { cache: "no-store", credentials: "same-origin" });
      if (!response.ok) { setAppliedJobs([]); return; }
      const data = await response.json().catch(() => ({}));
      setAppliedJobs(Array.isArray(data.items) ? data.items : []);
    } catch { setAppliedJobs([]); }
  }, []);

  const loadMyRecords = useCallback(async () => {
    try {
      const response = await fetch("/api/jobs/mine", { cache: "no-store", credentials: "same-origin" });
      if (!response.ok) { setMyProfile(null); setMyVacancies([]); return; }
      const data = await response.json().catch(() => ({}));
      setMyProfile(data.profile || null);
      setMyVacancies(Array.isArray(data.vacancies) ? data.vacancies : []);
    } catch { setMyProfile(null); setMyVacancies([]); }
  }, []);

  async function viewApplications(vacancy: MyVacancy) {
    setBusy(true); setError(""); setMessage(""); setSelectedMyVacancy(vacancy);
    try {
      const response = await fetch("/api/jobs/" + encodeURIComponent(vacancy.id) + "/applications", { cache: "no-store", credentials: "same-origin" });
      const data = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(data.error || "Applications could not be loaded.");
      setMyApplications(Array.isArray(data.items) ? data.items : []);
    } catch (reason) { setError(reason instanceof Error ? reason.message : "Applications could not be loaded."); }
    finally { setBusy(false); }
  }

  async function updateApplicationStatus(applicationId: string, status: string) {
    if (!selectedMyVacancy) return;
    setError(""); setMessage("");
    try {
      const response = await fetch("/api/jobs/" + encodeURIComponent(selectedMyVacancy.id) + "/applications", {
        method: "PATCH", headers: { "Content-Type": "application/json" }, credentials: "same-origin", cache: "no-store",
        body: JSON.stringify({ applicationId, status })
      });
      const data = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(data.error || "Application status could not be updated.");
      setMyApplications(current => current.map(item => item.id === applicationId ? { ...item, status } : item));
      setMessage("Application status updated and the applicant was notified.");
    } catch (reason) { setError(reason instanceof Error ? reason.message : "Application status could not be updated."); }
  }

  async function downloadApplicantCv(fileId: string) {
    try {
      const response = await fetch("/api/jobs/cv/" + encodeURIComponent(fileId), { cache: "no-store", credentials: "same-origin" });
      if (!response.ok) {
        const data = await response.json().catch(() => ({}));
        throw new Error(data.error || "CV download failed.");
      }
      const blob = await response.blob();
      const url = URL.createObjectURL(blob);
      const anchor = document.createElement("a");
      anchor.href = url; anchor.download = "applicant-cv"; anchor.rel = "noopener";
      document.body.appendChild(anchor); anchor.click(); anchor.remove(); URL.revokeObjectURL(url);
    } catch (reason) { setError(reason instanceof Error ? reason.message : "CV download failed."); }
  }

  function startRenewalDraft(type: Mode, source: Record<string, unknown>) {
    setFormStep(0);
    setActiveWorkspace("work");
    const nextContent: Record<string, unknown> = { ...emptyContent(type), ...source };
    if (Array.isArray(nextContent.skills)) nextContent.skills = nextContent.skills.join(", ");
    if (Array.isArray(nextContent.employmentTypes)) nextContent.employmentTypes = nextContent.employmentTypes.join(", ");
    setMode(type);
    setEditing(null);
    setContent(nextContent);
    setDirty(true);
    autoSaveRequestId.current = null;
    editGeneration.current += 1;
    setError("");
    setMessage("Renewal draft started. It must be paid before a new 60-day term begins.");
    document.querySelector(".jobs-editor")?.scrollIntoView({ behavior: "smooth", block: "start" });
  }

  const loadRenewalStatus = useCallback(async () => {
    try {
      const response = await fetch("/api/jobs/auto-renew", { cache: "no-store", credentials: "same-origin" });
      if (!response.ok) { setRenewalStatus(null); return; }
      const data = await response.json().catch(() => null);
      if (data?.profile && data?.vacancies) setRenewalStatus(data);
    } catch { setRenewalStatus(null); }
  }, []);

  async function disableAutoRenewal() {
    setBusy(true); setError(""); setMessage("");
    try {
      const response = await fetch("/api/jobs/auto-renew", {
        method: "PATCH", headers: { "Content-Type": "application/json" }, credentials: "same-origin", cache: "no-store",
        body: JSON.stringify({ enabled: false })
      });
      const data = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(data.error || "Automatic renewal could not be disabled.");
      setMessage(data.note || "Automatic renewal disabled.");
      await loadRenewalStatus();
    } catch (reason) { setError(reason instanceof Error ? reason.message : "Automatic renewal could not be disabled."); }
    finally { setBusy(false); }
  }

  const loadDrafts = useCallback(async () => {
    const response = await fetch("/api/jobs/drafts", { cache: "no-store" });
    const data = await response.json().catch(() => ({}));
    if (response.ok) setDrafts(Array.isArray(data.items) ? data.items : []);
    else if (response.status !== 401) throw new Error(data.error || "Your drafts could not be loaded.");
  }, []);

  const loadJobs = useCallback(async (q = "") => {
    const response = await fetch("/api/jobs?q=" + encodeURIComponent(q), { cache: "no-store" });
    const data = await response.json().catch(() => ({}));
    if (!response.ok) throw new Error(data.error || "Jobs could not be loaded.");
    setJobs(Array.isArray(data.items) ? data.items : []);
  }, []);

  useEffect(() => {
    let active = true;
    Promise.all([loadDrafts(), loadJobs(), loadRenewalStatus(), loadMyRecords(), loadAppliedJobs()]).catch(reason => { if (active) setError(reason instanceof Error ? reason.message : "Jobs & Careers could not be loaded."); })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [loadDrafts, loadJobs, loadRenewalStatus, loadMyRecords, loadAppliedJobs]);

  useEffect(() => {
    const form = document.querySelector<HTMLFormElement>(".jobs-editor form");
    if (!form) return;
    form.querySelectorAll<HTMLElement>("[data-wizard-step]").forEach((group) => {
      const step = Number(group.dataset.wizardStep);
      const visible = step === formStep;
      group.hidden = !visible;
      group.querySelectorAll<HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement>("input, textarea, select").forEach((field) => {
        field.disabled = !visible;
      });
    });
  }, [formStep, mode, activeWorkspace]);

  const maxFormStep = mode === "vacancy" ? 6 : 4;
  const seekerDrafts = useMemo(() => drafts.filter(item => item.type === "seeker_profile"), [drafts]);
  const vacancyDrafts = useMemo(() => drafts.filter(item => item.type === "vacancy"), [drafts]);

  // Persist the first draft and subsequent edits after a short idle period. All writes
  // go to the authenticated server API; browser storage is never used for private records.
  useEffect(() => {
    if (!dirty || signedIn !== true || busy) return;
    const generation = editGeneration.current;
    const modeAtSave = mode;
    const contentAtSave = { ...content };
    const editingAtSave = editing;
    if (!editingAtSave && !autoSaveRequestId.current) {
      autoSaveRequestId.current = crypto.randomUUID();
    }
    const timer = window.setTimeout(async () => {
      setAutoSaving(true);
      try {
        const response = await fetch(editingAtSave ? "/api/jobs/drafts/" + encodeURIComponent(editingAtSave.id) : "/api/jobs/drafts", {
          method: editingAtSave ? "PATCH" : "POST",
          headers: { "Content-Type": "application/json" },
          credentials: "same-origin",
          cache: "no-store",
          body: JSON.stringify(editingAtSave
            ? { content: contentAtSave, expectedVersion: editingAtSave.version }
            : { type: modeAtSave, content: contentAtSave, clientRequestId: autoSaveRequestId.current })
        });
        const data = await response.json().catch(() => ({}));
        if (!response.ok) {
          if (data.conflict) setError("This draft changed on another device. Reload the latest saved version before continuing; your current text remains on screen.");
          else setError(data.error || "Autosave could not be confirmed. Your text remains on screen.");
          return;
        }
        const saved = data.item as Draft;
        setDrafts(current => [saved, ...current.filter(item => item.id !== saved.id)]);
        if (mode === modeAtSave) {
          setEditing(saved);
          autoSaveRequestId.current = null;
        }
        if (editGeneration.current === generation) {
          setDirty(false);
          setMessage("Autosaved privately. No payment or publication timer has started.");
        }
      } catch {
        setError("Autosave could not be confirmed. Your text remains on screen; reconnect and continue editing to retry.");
      }
    }, 900);
    return () => window.clearTimeout(timer);
  }, [dirty, signedIn, busy, mode, content, editing]);

  function changeMode(next: Mode) {
    setFormStep(0);
    setMode(next);
    setContent(emptyContent(next));
    setEditing(null);
    setMessage("");
    setError("");
    setDirty(false);
    autoSaveRequestId.current = null;
    editGeneration.current += 1;
  }

  function updateField(key: string, value: unknown) {
    editGeneration.current += 1;
    setDirty(true);
    setContent(current => ({ ...current, [key]: value }));
  }

  async function uploadCv(file: File | undefined) {
    if (!file) return;
    setCvBusy(true); setError(""); setMessage("");
    try {
      const form = new FormData();
      form.append("file", file);
      const response = await fetch("/api/jobs/cv", { method: "POST", credentials: "same-origin", cache: "no-store", body: form });
      const data = await response.json().catch(() => ({}));
      if (!response.ok || typeof data.fileId !== "string") throw new Error(data.error || "CV upload failed.");
      updateField("cvFileId", data.fileId);
      setMessage("CV uploaded to private storage and attached to your profile. It is not publicly accessible.");
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "CV upload failed.");
    } finally { setCvBusy(false); }
  }

  function editDraft(draft: Draft) {
    setFormStep(0);
    setActiveWorkspace("work");
    setMode(draft.type);
    setContent({ ...emptyContent(draft.type), ...draft.content });
    setEditing(draft);
    setDirty(false);
    autoSaveRequestId.current = null;
    editGeneration.current += 1;
    setMessage("Editing private draft. Last server-confirmed save: " + displayDate(draft.lastSavedAt));
    setError("");
    window.scrollTo({ top: 0, behavior: "smooth" });
  }

  async function saveDraft() {
    const generationAtSave = editGeneration.current;
    setBusy(true); setError(""); setMessage("");
    try {
      const requestBody = { type: mode, content, ...(editing ? { expectedVersion: editing.version } : { clientRequestId: crypto.randomUUID() }) };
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
      if (editGeneration.current === generationAtSave) setDirty(false);
      else setDirty(true);
      autoSaveRequestId.current = null;
      await loadDrafts();
      setMessage("Draft saved privately at " + new Intl.DateTimeFormat("en-GH", { dateStyle: "medium", timeStyle: "short" }).format(new Date(saved.lastSavedAt)) + ". No payment or publication timer has started.");
    } catch {
      setError("Could not confirm the save. Your text remains on this screen; retry when your connection is stable.");
    } finally { setBusy(false); }
  }

  async function deleteDraft(draft: Draft) {
    if (!window.confirm("Delete this private draft permanently?")) return;
    setError(""); setMessage("");
    try {
      const response = await fetch("/api/jobs/drafts/" + encodeURIComponent(draft.id), { method: "DELETE" });
      const data = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(data.error || "Draft could not be deleted.");
      setDrafts(current => current.filter(item => item.id !== draft.id));
      if (editing?.id === draft.id) { setEditing(null); setContent(emptyContent(mode)); }
      setMessage("Draft deleted.");
    } catch (reason) { setError(reason instanceof Error ? reason.message : "Draft could not be deleted."); }
  }

  async function startPayment(type: "seeker_profile" | "hirer_package") {
    setBusy(true); setError(""); setMessage("");
    try {
      const vacancyDraftIds = selectedVacancyDraftIds.length ? selectedVacancyDraftIds : (editing?.type === "vacancy" ? [editing.id] : []);
      const payload = type === "seeker_profile"
        ? { type, draftId: editing?.type === "seeker_profile" ? editing.id : "" }
        : { type, draftIds: vacancyDraftIds };
      if (type === "seeker_profile" && !payload.draftId) {
        setError("Save or open your job-seeker profile draft before publishing.");
        return;
      }
      if (type === "hirer_package" && (vacancyDraftIds.length < 1 || vacancyDraftIds.length > 2)) {
        setError("Save or select one or two vacancy drafts before publishing."); return;
      }
      const response = await fetch("/api/jobs/payments/initialize", {
        method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(payload)
      });
      const data = await response.json().catch(() => ({}));
      if (!response.ok) { setError(data.error || "Your listing could not be published."); return; }
      if (data.free === true && data.published === true) {
        setMessage(data.message || "Published for free. Jobs & Careers is free until further notice.");
        setEditing(null); setContent(emptyContent(mode)); setSelectedVacancyDraftIds([]);
        await Promise.all([loadMyRecords(), loadDrafts(), loadJobs(query)]);
        return;
      }
      if (typeof data.authorizationUrl !== "string") { setError(data.error || "Your listing could not be published."); return; }
      window.location.assign(data.authorizationUrl);
    } catch {
      setError("Checkout could not be started. Your saved drafts remain private; retry when your connection is stable.");
    } finally { setBusy(false); }
  }

  async function searchJobs(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault(); setError("");
    try { await loadJobs(query); } catch (reason) { setError(reason instanceof Error ? reason.message : "Search failed."); }
  }

  return <main className="jobs-page">
    <div className="jobs-shell">
      <MarketplaceHeader className="jobs-header-shell">
      <div className="jobs-announcement market-announcement-carousel" role="region" aria-label="Kejetia Online Mall announcements and marketplace services">
        <MarketplaceAnnouncementMarquee
          label="Marketplace announcements"
          items={[
            <span key="jobs-career-help" className="jobs-announcement-item"><Headphones size={14} aria-hidden="true" /><strong>Career help in Asante Twi</strong><span>Learn about job search and available help options</span></span>,
            <span key="jobs-across-ghana" className="jobs-announcement-item"><BriefcaseBusiness size={14} aria-hidden="true" /><strong>Find great opportunities across Ghana</strong><span>Explore vacancies in all 16 regions</span></span>,
            <span key="jobs-grow-career" className="jobs-announcement-item"><Building2 size={14} aria-hidden="true" /><strong>Grow your career</strong><span>Join thousands of professionals today!</span></span>
          ]}
          secondsPerItem={11}
        />
        <MarketplaceAnnouncementPanel
          id="jobs-marketplace-services"
          label="Marketplace services"
          className="market-announcement-lane-services"
          viewportClassName="market-announcement-service-viewport"
          trackClassName="market-announcement-service-track"
          interval={6800}
          items={[
            <div className="market-announcement-service-item" key="jobs-careers"><BriefcaseBusiness size={14} strokeWidth={2} aria-hidden="true" /><strong>Find jobs in Ghana</strong><span className="market-announcement-service-detail">Explore vacancies across all 16 regions.</span><Link href="/jobs#jobs-listings" className="market-announcement-service-action">Explore jobs <span aria-hidden="true">›</span></Link></div>,
            <div className="market-announcement-service-item" key="kejetia-ai-jobs"><Volume2 size={14} strokeWidth={2} aria-hidden="true" /><strong>Kejetia AI</strong><span className="market-announcement-service-detail">Ask in Twi or get help finding the right job.</span><Link href="/support/ai" className="market-announcement-service-action">Try Kejetia AI <span aria-hidden="true">→</span></Link></div>,
            <div className="market-announcement-service-item" key="grow-career"><Building2 size={14} strokeWidth={2} aria-hidden="true" /><strong>Grow your career</strong><span className="market-announcement-service-detail">Create your profile and discover opportunities.</span><button type="button" className="market-announcement-service-action" onClick={() => setPostChooserOpen(true)}>Get started <span aria-hidden="true">›</span></button></div>,
            <div className="market-announcement-service-item" key="jobs-support"><Headphones size={14} strokeWidth={2} aria-hidden="true" /><strong>Need help?</strong><span className="market-announcement-service-detail">Get support for your account or applications.</span><Link href="/help" className="market-announcement-service-action">Visit support <span aria-hidden="true">›</span></Link></div>

          ]}
        />
      </div>
      <div className="container header-main marketplace-header-main jobs-mall-header" aria-label="Kejetia Jobs and Careers header">
        <div className="workspace-menu-row jobs-header-menu-wrap jobs-header-action-wrap" onMouseEnter={() => setHeaderPopover("workspace")} onMouseLeave={() => setHeaderPopover(current => current === "workspace" ? null : current)}>
          <button type="button" className="icon-button workspace-menu-toggle global-workspace-toggle jobs-header-menu-button" aria-label={headerPopover === "workspace" ? "Close workspace menu" : "Open workspace menu"} aria-expanded={headerPopover === "workspace"} aria-controls="jobs-workspace-menu" onClick={() => toggleHeaderPopover("workspace")}>
            <Menu size={23} strokeWidth={2.2} aria-hidden="true"/>
          </button>
          {headerPopover === "workspace" && <div className="workspace-menu-panel workspace-menu-panel-grouped jobs-workspace-popover" id="jobs-workspace-menu" role="dialog" aria-label="Kejetia workspace menu">
            <WorkspaceMenuHeader onClose={() => setHeaderPopover(null)} />
            <WorkspaceMenuContent onNavigate={() => setHeaderPopover(null)} />
          </div>}
        </div>
        <div className="jobs-header-brand-group jobs-header-identity">
          <Link href="/" className="brand brand-logo-link brand-lockup-motion jobs-mall-brand" aria-label="Kejetia Online Mall home">
            <Image src="/kejetia-market-logo-1140.webp" alt="KEJETIA MARKET ONLINE SHOPPING MALL" width={1140} height={380} sizes="(max-width: 380px) 120px, (max-width: 760px) 145px, 150px" priority unoptimized/>
          </Link>
        </div>
        <form className="search-bar kejetia-ai-search-bar jobs-mall-header-search" onSubmit={searchJobs}>
          <button type="button" className="search-tool-button search-add-button" aria-label="Create a job profile or vacancy" title="Create a job profile or vacancy" onClick={() => setPostChooserOpen(true)}><Plus size={22} strokeWidth={1.8} aria-hidden="true"/></button>
          <input value={query} onChange={event => setQuery(event.target.value)} placeholder="Search jobs by title, skills, company..." aria-label="Search jobs by title, skills or company"/>
          <button type="button" className="search-tool-button search-microphone-button" aria-label="Voice search jobs" title="Voice search jobs" onClick={() => {
            const speechWindow = window as SpeechWindow;
            const Recognition = speechWindow.SpeechRecognition || speechWindow.webkitSpeechRecognition;
            if (!Recognition) { setError("Voice search is not supported by this browser. You can type your job search instead."); return; }
            const recognition = new Recognition();
            recognition.lang = headerLanguage === "tw" ? "ak-GH" : headerLanguage === "fr" ? "fr-FR" : "en-GH";
            recognition.interimResults = false;
            recognition.maxAlternatives = 1;
            recognition.onresult = event => {
              const transcript = event.results[0]?.[0]?.transcript?.trim();
              if (transcript) { setQuery(transcript); void loadJobs(transcript); }
            };
            recognition.onerror = () => setError("Voice search could not start. Please type your search instead.");
            recognition.start();
          }}><Mic size={19} aria-hidden="true"/></button>
          <button type="submit" className="search-submit-icon kejetia-ai-submit" aria-label="Search jobs" title="Search jobs"><Sparkles size={18} strokeWidth={1.9} aria-hidden="true"/></button>
        </form>
        <div className="jobs-header-filter-wrap header-filter-wrap jobs-header-action-wrap" onMouseEnter={() => setHeaderPopover("filter")} onMouseLeave={() => setHeaderPopover(current => current === "filter" ? null : current)}>
          <button type="button" className="jobs-header-action jobs-header-filter-button header-filter-button" aria-label="Open job filters" aria-haspopup="dialog" aria-expanded={headerPopover === "filter"} onClick={() => toggleHeaderPopover("filter")}>
            <SlidersHorizontal size={17} aria-hidden="true"/><span>Filter</span>
          </button>
          {headerPopover === "filter" && <div className="jobs-header-popover jobs-filter-popover" role="dialog" aria-label="Filter job opportunities">
            <div className="jobs-filter-heading"><strong>Filter jobs</strong><button type="button" aria-label="Close job filters" onClick={() => setHeaderPopover(null)}>×</button></div>
            <label>Category<select value={categoryFilter} onChange={event => setCategoryFilter(event.target.value)}><option value="all">All categories</option>{JOB_CATEGORIES.map(category => <option key={category} value={category}>{category}</option>)}</select></label>
            <label>Region<select value={regionFilter} onChange={event => { setRegionFilter(event.target.value); setDistrictFilter("all"); }}><option value="all">All regions</option>{Object.keys(GHANA_DISTRICTS_BY_REGION).sort((x,y) => x.localeCompare(y)).map(region => <option key={region} value={region}>{region}</option>)}</select></label>
            <label>District<select value={districtFilter} onChange={event => setDistrictFilter(event.target.value)}><option value="all">All districts</option>{districtOptions.map(district => <option key={district} value={district}>{district}</option>)}</select></label>
            <label>Employment type<select value={employmentTypeFilter} onChange={event => setEmploymentTypeFilter(event.target.value)}><option value="all">All types</option><option value="full-time">Full-time</option><option value="part-time">Part-time</option><option value="contract">Contract</option><option value="internship">Internship</option><option value="freelance">Freelance</option><option value="temporary">Temporary</option><option value="volunteer">Volunteer</option></select></label>
            <label>Work arrangement<select value={workplaceFilter} onChange={event => setWorkplaceFilter(event.target.value)}><option value="all">All arrangements</option><option value="on-site">On-site</option><option value="hybrid">Hybrid</option><option value="remote">Remote</option></select></label>
            <div className="jobs-filter-salary"><label>Minimum salary (GH₵)<input type="number" min="0" value={salaryMinFilter} onChange={event => setSalaryMinFilter(event.target.value)} placeholder="Any"/></label><label>Maximum salary (GH₵)<input type="number" min="0" value={salaryMaxFilter} onChange={event => setSalaryMaxFilter(event.target.value)} placeholder="Any"/></label></div>
            <button type="button" className="jobs-filter-apply" onClick={() => { setHeaderPopover(null); document.getElementById("jobs-listings")?.scrollIntoView({ behavior: "smooth", block: "start" }); }}>Apply filters</button>
            <button type="button" className="jobs-filter-clear" onClick={() => { setCategoryFilter("all"); setRegionFilter("all"); setDistrictFilter("all"); setEmploymentTypeFilter("all"); setWorkplaceFilter("all"); setSalaryMinFilter(""); setSalaryMaxFilter(""); }}>Clear filters</button>
          </div>}
        </div>
        <nav className="header-actions jobs-mall-header-links" aria-label="Jobs navigation">
          <div className="jobs-header-action-wrap jobs-language-menu storefront-language-wrap" onMouseEnter={() => setHeaderPopover("language")} onMouseLeave={() => setHeaderPopover(current => current === "language" ? null : current)}>
            <button type="button" className="jobs-header-action storefront-language-button" aria-label="Choose language" aria-haspopup="menu" aria-expanded={headerPopover === "language"} onClick={() => toggleHeaderPopover("language")}>
              <span className="storefront-country-flag" role="img" aria-label="Ghana flag" title="Ghana"><span className="storefront-country-flag-star" aria-hidden="true">★</span></span><Globe2 size={18} aria-hidden="true"/><span>{headerLanguage === "tw" ? "Asante Twi" : headerLanguage === "fr" ? "Français" : "English"}</span><ChevronDown size={13} aria-hidden="true"/>
            </button>
            {headerPopover === "language" && <div className="jobs-header-popover" role="menu" aria-label="Choose language">
              <strong>Language</strong>
              <button type="button" role="menuitemradio" aria-checked={headerLanguage === "en"} onClick={() => chooseHeaderLanguage("en")}>English {headerLanguage === "en" ? "✓" : ""}</button>
              <button type="button" role="menuitemradio" aria-checked={headerLanguage === "tw"} onClick={() => chooseHeaderLanguage("tw")}>Asante Twi {headerLanguage === "tw" ? "✓" : ""}</button>
              <button type="button" role="menuitemradio" aria-checked={headerLanguage === "fr"} onClick={() => chooseHeaderLanguage("fr")}>Français {headerLanguage === "fr" ? "✓" : ""}</button>
            </div>}
          </div>
          <div className="jobs-header-action-wrap header-support-menu-wrap" onMouseEnter={() => setHeaderPopover("support")} onMouseLeave={() => setHeaderPopover(current => current === "support" ? null : current)}>
            <button type="button" className="jobs-header-action header-action header-support-action" aria-label="Support" aria-haspopup="menu" aria-expanded={headerPopover === "support"} onClick={() => toggleHeaderPopover("support")}><Headphones size={18} aria-hidden="true"/><span>Support</span></button>
            {headerPopover === "support" && <MarketplaceSupportMenu onSelect={() => setHeaderPopover(null)} />}
          </div>
          <MarketplaceMessagesLink authenticated={signedIn === true} className="jobs-header-icon-action header-action messages-header-action" ariaLabel="Messages" title="Messages"><MessageCircle size={19} aria-hidden="true"/><span>Messages</span></MarketplaceMessagesLink>
          <Link href={signedIn === true ? "/?notifications=1" : "/account?returnTo=%2F%3Fnotifications%3D1&authReason=notifications"} className="jobs-header-icon-action header-action notification-trigger" aria-label="Notifications" title="Notifications"><Bell size={19} aria-hidden="true"/><span>Notifications</span></Link>
          <Link href="/account?returnTo=%2Faccount%3Fsection%3Dprofile&authReason=profile" className="jobs-profile-action header-action account-header-action" aria-label={signedIn === true ? "Profile" : "Sign in"} title={signedIn === true ? "Profile" : "Sign in"}><UserRound size={17} aria-hidden="true"/><span>{signedIn === true ? "Profile" : "Sign in"}</span></Link>
        </nav>
      </div>
      <nav className="jobs-secondary-nav" aria-label="Quick job navigation">
        <button type="button" className="jobs-secondary-nav__primary" onClick={() => toggleHeaderPopover("filter")} aria-label="Browse job categories and filters" aria-expanded={headerPopover === "filter"}>
          <BriefcaseBusiness size={18} aria-hidden="true" />
          <span>Job Categories</span>
          <ChevronDown size={16} aria-hidden="true" />
        </button>
        <button type="button" className={`jobs-secondary-nav__item ${listingTab === "full-time" ? "is-active" : ""}`} onClick={() => { setListingTab("full-time"); document.getElementById("jobs-listings")?.scrollIntoView({ behavior: "smooth", block: "start" }); }}>
          <BriefcaseBusiness size={17} aria-hidden="true" /><span>Full-time</span>
        </button>
        <button type="button" className={`jobs-secondary-nav__item ${listingTab === "part-time" ? "is-active" : ""}`} onClick={() => { setListingTab("part-time"); document.getElementById("jobs-listings")?.scrollIntoView({ behavior: "smooth", block: "start" }); }}>
          <BriefcaseBusiness size={17} aria-hidden="true" /><span>Part-time</span>
        </button>
        <button type="button" className={`jobs-secondary-nav__item ${listingTab === "remote" ? "is-active" : ""}`} onClick={() => { setListingTab("remote"); document.getElementById("jobs-listings")?.scrollIntoView({ behavior: "smooth", block: "start" }); }}>
          <MapPin size={17} aria-hidden="true" /><span>Remote</span>
        </button>
        <button type="button" className={`jobs-secondary-nav__item ${listingTab === "internship" ? "is-active" : ""}`} onClick={() => { setListingTab("internship"); document.getElementById("jobs-listings")?.scrollIntoView({ behavior: "smooth", block: "start" }); }}>
          <ShieldCheck size={17} aria-hidden="true" /><span>Internship</span>
        </button>
        <button type="button" className={`jobs-secondary-nav__item ${listingTab === "contract" ? "is-active" : ""}`} onClick={() => { setListingTab("contract"); document.getElementById("jobs-listings")?.scrollIntoView({ behavior: "smooth", block: "start" }); }}>
          <FileText size={17} aria-hidden="true" /><span>Contract</span>
        </button>
        <button type="button" className="jobs-secondary-nav__search" onClick={() => { document.querySelector<HTMLInputElement>(".jobs-mall-header-search input")?.focus(); window.scrollTo({ top: 0, behavior: "smooth" }); }}>
          <Search size={17} aria-hidden="true" /><span>Search Jobs</span>
        </button>
      </nav>
      </MarketplaceHeader>
      <header className="jobs-hero">
        <div className="jobs-hero-copy">
          <span className="jobs-eyebrow">KEJETIA CAREERS</span>
          <h1>Find work.<br/>Build your <em>future.</em></h1>
          <p>Discover amazing job opportunities in Ghana</p>
          <div className="jobs-hero-actions"><button type="button" className="jobs-button jobs-button-primary" onClick={() => document.getElementById("jobs-listings")?.scrollIntoView({ behavior: "smooth", block: "start" })}>Browse Jobs <span aria-hidden="true">→</span></button><button type="button" className="jobs-button jobs-button-secondary" onClick={() => setPostChooserOpen(true)}>Post a Job</button></div>
        </div>
        <div className="jobs-hero-panel" aria-label="Career opportunities in Ghana"><div className="jobs-hero-photo-overlay"><strong>Find your next opportunity</strong><span>Careers across Ghana</span></div></div>
      </header>

      <nav className="jobs-shortcuts" aria-label="Jobs and Careers tools">
        <button type="button" onClick={() => document.getElementById("jobs-listings")?.scrollIntoView({ behavior: "smooth", block: "start" })}>Explore vacancies</button>
        <button type="button" onClick={() => document.getElementById("jobs-candidates")?.scrollIntoView({ behavior: "smooth", block: "start" })}>Talent directory</button>
        <button type="button" className="jobs-shortcut-primary" onClick={() => setPostChooserOpen(true)}>Create profile or vacancy <span aria-hidden="true">＋</span></button>
        <button type="button" onClick={() => { const next = activeWorkspace === "account" ? "none" : "account"; setActiveWorkspace(next); if (next === "account") window.setTimeout(() => document.getElementById("jobs-account")?.scrollIntoView({ behavior: "smooth", block: "start" }), 0); }}>My Jobs &amp; Careers</button>
      </nav>

      {renewalStatus && (renewalStatus.profile.enabled || renewalStatus.vacancies.enabledCount > 0) && <section className="jobs-renewal-settings"><div><strong>Automatic renewal is enabled</strong><p>{renewalStatus.profile.enabled ? "Job-seeker profile: " + displayDate(renewalStatus.profile.expiresAt) + ". " : ""}{renewalStatus.vacancies.enabledCount > 0 ? renewalStatus.vacancies.enabledCount + " vacancy listing(s) have automatic renewal enabled." : ""} Turn it off before the seven-day renewal attempt to prevent future automatic charges.</p></div><button className="jobs-button jobs-button-secondary" type="button" disabled={busy} onClick={() => void disableAutoRenewal()}>Turn off auto-renewal</button></section>}

      {postChooserOpen && <div className="jobs-post-overlay" role="presentation" onMouseDown={event => { if (event.target === event.currentTarget) setPostChooserOpen(false); }}>
        <section className="jobs-post-dialog" role="dialog" aria-modal="true" aria-labelledby="jobs-post-title">
          <button className="jobs-post-close" type="button" aria-label="Close post options" onClick={() => setPostChooserOpen(false)}>×</button>
          <h2 id="jobs-post-title">What would you like to post?</h2>
          <p>Choose the option that matches what you need. You can save a private draft before publishing.</p>
          <button type="button" className="jobs-post-choice" onClick={() => { setPostChooserOpen(false); setActiveWorkspace("work"); setWorkflowStarted(true); changeMode("seeker_profile"); window.setTimeout(() => document.querySelector(".jobs-editor")?.scrollIntoView({ behavior: "smooth", block: "start" }), 0); }}>
            <span className="jobs-post-choice-icon" aria-hidden="true">↗</span><span><strong>I am looking for work</strong><small>Create a job-seeker profile and share your skills.</small></span><span aria-hidden="true">›</span>
          </button>
          <button type="button" className="jobs-post-choice" onClick={() => { setPostChooserOpen(false); setActiveWorkspace("work"); setWorkflowStarted(true); changeMode("vacancy"); window.setTimeout(() => document.querySelector(".jobs-editor")?.scrollIntoView({ behavior: "smooth", block: "start" }), 0); }}>
            <span className="jobs-post-choice-icon" aria-hidden="true">＋</span><span><strong>I am hiring</strong><small>Create a vacancy and reach potential candidates.</small></span><span aria-hidden="true">›</span>
          </button>
        </section>
      </div>}

      <div className="jobs-results-layout"><div className="jobs-main-column">
      <section className="jobs-listings" id="jobs-listings">
        <div className="jobs-listings-heading"><div><span className="jobs-section-label">FIND YOUR NEXT ROLE</span><h2>{listingTab === "all" ? "Explore published jobs" : listingTab === "remote" ? "Remote jobs" : listingTab === "full-time" ? "Full-time jobs" : listingTab === "part-time" ? "Part-time jobs" : listingTab === "internship" ? "Internship jobs" : listingTab === "contract" ? "Contract jobs" : "Freelance jobs"}</h2><p>Browse current vacancies and narrow the results to the opportunity you want.</p></div><span className="jobs-results-count">{visibleJobs.length} {visibleJobs.length === 1 ? "job" : "jobs"}</span></div>
        <div className="jobs-listing-tabs" role="group" aria-label="Filter job listings">
          {(["all", "full-time", "part-time", "remote", "internship", "contract", "freelance"] as const).map(tab => {
            const labels = { all: "All Jobs", "full-time": "Full-time", "part-time": "Part-time", remote: "Remote", internship: "Internship", contract: "Contract", freelance: "Freelance" };
            return <button key={tab} type="button" className={listingTab === tab ? "active" : ""} aria-pressed={listingTab === tab} onClick={() => setListingTab(tab)}>{labels[tab]}</button>;
          })}
        </div>
        <form className="jobs-search jobs-listing-search" onSubmit={searchJobs}><Search size={19}/><input value={query} onChange={event => setQuery(event.target.value)} placeholder="Search job titles, skills or locations" aria-label="Search published jobs"/><button type="submit">Search jobs</button></form>
        <div className="jobs-advanced-filters" role="group" aria-label="Advanced job filters">
          <label>Categories<select value={categoryFilter} onChange={event => setCategoryFilter(event.target.value)} aria-label="Filter by job category">
            <option value="all">All categories</option>{JOB_CATEGORIES.map(category => <option key={category} value={category}>{category}</option>)}
          </select></label>
          <label>Location<input value={locationFilter} onChange={event => setLocationFilter(event.target.value)} placeholder="City, town or keyword" aria-label="Filter by location"/></label>
          <label>All Regions<select value={regionFilter} onChange={event => { setRegionFilter(event.target.value); setDistrictFilter("all"); }} aria-label="Filter by Ghana region">
            <option value="all">All Regions</option><option>Ahafo</option><option>Ashanti</option><option>Bono</option><option>Bono East</option><option>Central</option><option>Eastern</option><option>Greater Accra</option><option>North East</option><option>Northern</option><option>Oti</option><option>Savannah</option><option>Upper East</option><option>Upper West</option><option>Volta</option><option>Western</option><option>Western North</option>
          </select></label>
          <label>All Districts<select value={districtFilter} onChange={event => setDistrictFilter(event.target.value)} aria-label="Filter by district or town">
            <option value="all">All Districts</option>{districtOptions.map(district => <option key={district} value={district}>{district}</option>)}
          </select></label>
          <label>Minimum salary (GH₵/month)<input type="number" min="0" max="1000000" inputMode="numeric" value={salaryMinFilter} onChange={event => setSalaryMinFilter(event.target.value)} placeholder="No minimum" aria-label="Filter by minimum monthly salary"/></label>
          <label>Maximum salary (GH₵/month)<input type="number" min="0" max="1000000" inputMode="numeric" value={salaryMaxFilter} onChange={event => setSalaryMaxFilter(event.target.value)} placeholder="No maximum" aria-label="Filter by maximum monthly salary"/></label>
          <label>Employment type<select value={employmentTypeFilter} onChange={event => setEmploymentTypeFilter(event.target.value)} aria-label="Filter by employment type">
            <option value="all">All employment types</option><option value="full-time">Full-time</option><option value="part-time">Part-time</option><option value="internship">Internship</option><option value="contract">Contract</option><option value="freelance">Freelance</option><option value="temporary">Temporary</option><option value="volunteer">Volunteer</option>
          </select></label>
          <label>Work arrangement<select value={workplaceFilter} onChange={event => setWorkplaceFilter(event.target.value)} aria-label="Filter by work arrangement">
            <option value="all">All arrangements</option><option value="on-site">On-site</option><option value="hybrid">Hybrid</option><option value="remote">Remote</option>
          </select></label>
          <button type="button" className="jobs-clear-filters" onClick={() => { setLocationFilter(""); setRegionFilter("all"); setDistrictFilter("all"); setCategoryFilter("all"); setSalaryMinFilter(""); setSalaryMaxFilter(""); setEmploymentTypeFilter("all"); setWorkplaceFilter("all"); setListingTab("all"); setQuery(""); void loadJobs("").catch(reason => setError(reason instanceof Error ? reason.message : "Filters could not be cleared.")); }}>Clear Filters</button>
        </div>
        {visibleJobs.length === 0 ? <div className="jobs-no-results"><BriefcaseBusiness size={25}/><strong>No published vacancies found</strong><p>Try another search, or save a vacancy draft if you are hiring.</p></div> : <div className="jobs-vacancy-grid">{visibleJobs.map(job => {
          const methods = Array.isArray(job.applicationMethods) ? job.applicationMethods : [];
          return <article className="jobs-vacancy-card" key={job.id}><span className="jobs-job-type">{String(job.employmentType || "Opportunity").replaceAll("-", " ")}</span><h3>{job.title}</h3><p className="jobs-employer">{job.employerName || "Employer"}</p><p className="jobs-location"><MapPin size={15}/>{job.location || "Ghana"}</p>{(job.salaryMin != null || job.salaryMax != null) && job.salaryDisclosure !== "not_disclosed" && <p className="jobs-salary">{job.salaryMin != null && job.salaryMax != null ? `GH₵${Number(job.salaryMin).toLocaleString("en-GH")}–${Number(job.salaryMax).toLocaleString("en-GH")} / month` : job.salaryMin != null ? `From GH₵${Number(job.salaryMin).toLocaleString("en-GH")} / month` : `Up to GH₵${Number(job.salaryMax).toLocaleString("en-GH")} / month`}</p>}<p className="jobs-description">{job.description || "See the vacancy details for more information."}</p><div className="jobs-card-footer"><span>Published {displayDate(job.publishedAt)}</span><span>Expires {displayDate(job.expiresAt)}</span></div>{job.workplaceArrangement && <span className="jobs-workplace">{job.workplaceArrangement}</span>}
            <div className="jobs-apply-actions">
              {methods.includes("kejetia") && <JobApplicationForm vacancyId={job.id}/>}
              {methods.includes("direct") && (job.applicationEmail || job.applicationPhone) && <div className="jobs-direct-contact">
                {job.applicationEmail && <a href={"mailto:" + job.applicationEmail}>Email employer</a>}
                {job.applicationPhone && <a href={"tel:" + job.applicationPhone}>Call employer</a>}
              </div>}
              {methods.includes("external") && job.applicationUrl && /^https:\/\//i.test(job.applicationUrl) && <a className="jobs-button jobs-button-secondary" href={job.applicationUrl} target="_blank" rel="noopener noreferrer">Apply externally</a>}
            </div>
          </article>;
        })}</div>}
      </section>
      </div><aside className="jobs-right-rail" aria-label="Job search assistance">
        <JobSearchAssistant onSearch={value => { setQuery(value); void loadJobs(value).catch(reason => setError(reason instanceof Error ? reason.message : "Search failed.")); document.getElementById("jobs-listings")?.scrollIntoView({ behavior: "smooth", block: "start" }); }} />
        <button type="button" className="jobs-post-job-card" onClick={() => setPostChooserOpen(true)}><span className="jobs-post-job-icon">▣</span><span><strong>Post a Job</strong><small>Reach top talent in Ghana</small></span><b aria-hidden="true">→</b></button>
      </aside></div>
      <JobCandidateSearch />

      {activeWorkspace === "work" && <div className="jobs-workspace-grid" id="jobs-workspace">
        <section className="jobs-panel jobs-editor">
          <div className="jobs-panel-heading"><div><h2>{mode === "seeker_profile" ? "Create your job-seeker profile" : "Create a vacancy"}</h2></div><FileText size={21}/></div>
          <div className="jobs-mode-switch" role="group" aria-label="Choose Jobs and Careers workflow">
            <button type="button" aria-pressed={mode === "seeker_profile"} className={mode === "seeker_profile" ? "active" : ""} onClick={() => { setWorkflowStarted(true); changeMode("seeker_profile"); }}>Job seeker</button>
            <button type="button" aria-pressed={mode === "vacancy"} className={mode === "vacancy" ? "active" : ""} onClick={() => { setWorkflowStarted(true); changeMode("vacancy"); }}>Employer</button>
          </div>
          <p className="jobs-mode-intro">{mode === "seeker_profile" ? "Publish your skills and experience so employers can find you." : "Publish a vacancy and reach suitable candidates."}</p>
          {workflowStarted && <div className="jobs-workflow-fee" aria-live="polite">
            <strong>Free until further notice</strong>
            <span>{mode === "seeker_profile" ? "Create and publish your job-seeker profile at no charge for 60 days." : "Publish up to two vacancies at no charge for 60 days."}</span>
          </div>}
          <form onSubmit={event => { event.preventDefault(); void saveDraft(); }}>
            <label data-wizard-step={0}>{mode === "seeker_profile" ? "Professional headline" : "Job title"}<input required maxLength={160} value={String(content.title || "")} onChange={event => updateField("title", event.target.value)} placeholder={mode === "seeker_profile" ? "e.g. Registered Nurse seeking clinical roles" : "e.g. Customer Service Officer"}/></label>
            {mode === "vacancy" && <label data-wizard-step={0}>Employer or organisation<input required maxLength={160} value={String(content.employerName || "")} onChange={event => updateField("employerName", event.target.value)} placeholder="Company or organisation name"/></label>}
            <label data-wizard-step={mode === "seeker_profile" ? 0 : 1}>Location in Ghana<input maxLength={100} value={String(content.location || "")} onChange={event => updateField("location", event.target.value)} placeholder="e.g. Kumasi, Ashanti Region"/></label>
            {mode === "vacancy" && <label data-wizard-step={1}>Salary visibility<select value={String(content.salaryDisclosure || "not_disclosed")} onChange={event => updateField("salaryDisclosure", event.target.value)}><option value="not_disclosed">Do not display salary</option><option value="disclosed">Display salary</option><option value="range">Display salary range</option></select></label>}
            {mode === "vacancy" && <div className="jobs-form-row" data-wizard-step={2}>
              <label>Minimum monthly salary (GH₵)<input type="number" min="0" max="1000000" value={String(content.salaryMin ?? "")} onChange={event => updateField("salaryMin", event.target.value)} placeholder="Optional"/></label>
              <label>Maximum monthly salary (GH₵)<input type="number" min="0" max="1000000" value={String(content.salaryMax ?? "")} onChange={event => updateField("salaryMax", event.target.value)} placeholder="Optional"/></label>
            </div>}
            {mode === "vacancy" && <div className="jobs-form-row" data-wizard-step={3}>
              <label>Employment type<select value={String(content.employmentType || "full-time")} onChange={event => updateField("employmentType", event.target.value)}><option value="full-time">Full-time</option><option value="part-time">Part-time</option><option value="contract">Contract</option><option value="temporary">Temporary</option><option value="internship">Internship</option><option value="volunteer">Volunteer</option></select></label>
              <label>Work arrangement<select value={String(content.workplaceArrangement || "on-site")} onChange={event => updateField("workplaceArrangement", event.target.value)}><option value="on-site">On-site</option><option value="hybrid">Hybrid</option><option value="remote">Remote</option></select></label>
            </div>}
            <label data-wizard-step={mode === "seeker_profile" ? 1 : 4}>{mode === "seeker_profile" ? "Professional summary" : "Job description"}<textarea required rows={5} maxLength={12000} value={String(content.summary || content.description || "")} onChange={event => updateField(mode === "seeker_profile" ? "summary" : "description", event.target.value)} placeholder={mode === "seeker_profile" ? "Summarise your experience, strengths and career goals." : "Describe the role, responsibilities and what success looks like."}/></label>
            <label data-wizard-step={mode === "seeker_profile" ? 1 : 4}>Skills (separate with commas)<input value={Array.isArray(content.skills) ? content.skills.join(", ") : String(content.skills || "")} onChange={event => updateField("skills", event.target.value)} placeholder="e.g. communication, Excel, customer service"/></label>
            <label data-wizard-step={mode === "seeker_profile" ? 2 : 5}>{mode === "seeker_profile" ? "Qualifications and education" : "Qualifications and experience"}<textarea rows={3} value={String(content.qualifications || content.experience || "")} onChange={event => updateField(mode === "seeker_profile" ? "qualifications" : "qualifications", event.target.value)} placeholder="Add relevant qualifications or experience"/></label>
            {mode === "seeker_profile" && <label data-wizard-step={3} className="jobs-checkbox"><input type="checkbox" checked={content.discoverable === true} onChange={event => updateField("discoverable", event.target.checked)}/> Allow employers to discover my profile after I activate it.</label>}
            {mode === "seeker_profile" && <label data-wizard-step={3}>CV or résumé (PDF or DOCX, max 5 MB)<input type="file" accept=".pdf,.docx,application/pdf,application/vnd.openxmlformats-officedocument.wordprocessingml.document" disabled={cvBusy} onChange={event => { const file = event.currentTarget.files?.[0]; void uploadCv(file); event.currentTarget.value = ""; }}/><span className="jobs-small-note">{cvBusy ? "Uploading securely…" : content.cvFileId ? "A private CV is attached to this profile. It is shared with employers only when you apply." : "Optional. Your CV is stored privately and never served from a public file URL."}</span></label>}
            {mode === "vacancy" && <fieldset data-wizard-step={6} className="jobs-app-methods"><legend>How should candidates apply?</legend>
              {(["kejetia", "direct", "external"] as const).map(method => <label key={method}><input type="checkbox" checked={Array.isArray(content.applicationMethods) && content.applicationMethods.includes(method)} onChange={event => updateField("applicationMethods", event.target.checked ? [...new Set([...(Array.isArray(content.applicationMethods) ? content.applicationMethods : []), method])] : (Array.isArray(content.applicationMethods) ? content.applicationMethods.filter(item => item !== method) : []))}/>{method === "kejetia" ? "Apply on Kejetia" : method === "direct" ? "Contact the employer directly" : "External application link"}</label>)}
              {Array.isArray(content.applicationMethods) && content.applicationMethods.includes("external") && <label>External application URL<input type="url" value={String(content.applicationUrl || "")} onChange={event => updateField("applicationUrl", event.target.value)} placeholder="https://"/></label>}
              {Array.isArray(content.applicationMethods) && content.applicationMethods.includes("direct") && <label>Application email<input type="email" value={String(content.applicationEmail || "")} onChange={event => updateField("applicationEmail", event.target.value)} placeholder="recruitment@example.com"/></label>}
            </fieldset>}
            <div className="jobs-wizard-progress" aria-live="polite"><span>Step {formStep + 1} of {maxFormStep + 1}</span><div><span style={{ width: `${((formStep + 1) / (maxFormStep + 1)) * 100}%` }}/></div><strong>{formStep === maxFormStep ? "Review and save" : "Your progress is saved privately as you go"}</strong></div>
            <div className="jobs-editor-actions"><button className="jobs-button jobs-button-secondary" type="button" disabled={formStep === 0} onClick={() => setFormStep(step => Math.max(0, step - 1))}>Back</button>{formStep < maxFormStep ? <button className="jobs-button jobs-button-primary" type="button" onClick={() => { const form = document.querySelector<HTMLFormElement>(".jobs-editor form"); if (form?.reportValidity()) setFormStep(step => Math.min(maxFormStep, step + 1)); }}>Continue <span aria-hidden="true">→</span></button> : <><button className="jobs-button jobs-button-primary" type="submit" disabled={busy || cvBusy || autoSaving}>{autoSaving ? "Autosaving…" : busy ? "Saving…" : editing ? "Save changes" : "Save draft"}</button>{editing && <button className="jobs-button jobs-button-secondary" type="button" disabled={busy || dirty || autoSaving || cvBusy} onClick={() => void startPayment(mode === "seeker_profile" ? "seeker_profile" : "hirer_package")}>{mode === "seeker_profile" ? "Publish profile free" : "Publish vacancy free"}</button>}{editing && <button className="jobs-button jobs-button-secondary" type="button" onClick={() => { setEditing(null); setContent(emptyContent(mode)); setFormStep(0); setMessage(""); setError(""); }}>New draft</button>}</>}</div>
            {formStep === maxFormStep && <p className="jobs-small-note">Drafts are private and editable. Saving does not publish your listing or start its 60-day term.</p>}
          </form>
          {error && <p className="jobs-alert jobs-alert-error" role="alert">{error}</p>}
          {message && <p className="jobs-alert jobs-alert-success" role="status">{message}</p>}
        </section>

      </div>}

      {activeWorkspace === "account" && <section className="jobs-my-records" id="jobs-account">
        <div className="jobs-listings-heading"><div><h2>My Jobs &amp; Careers</h2><p>Manage your free profile and vacancies, republish at no charge, and review applications submitted to your listings.</p></div></div>
        {signedIn === true && drafts.length > 0 && <section className="jobs-account-subsection"><h3>Private drafts</h3><p>Only you can see these unfinished profiles and vacancies.</p><div className="jobs-draft-list">{drafts.map(draft => <article className="jobs-draft" key={draft.id}><div className="jobs-draft-main"><strong>{String(draft.content.title || (draft.type === "vacancy" ? "Untitled vacancy" : "Untitled profile"))}</strong><span>{draft.type === "vacancy" ? "Vacancy draft" : "Job-seeker profile"} · Saved {displayDate(draft.lastSavedAt)}</span></div><div className="jobs-draft-actions"><button type="button" onClick={() => editDraft(draft)}>Continue</button><button type="button" aria-label={"Delete " + String(draft.content.title || "draft")} onClick={() => void deleteDraft(draft)}><Trash2 size={15}/></button></div></article>)}</div></section>}
        {signedIn === false ? <p className="jobs-empty">Sign in to manage your profile, free vacancies and applications.</p> : !myProfile && myVacancies.length === 0 ? <p className="jobs-empty">You have no active job-seeker profile or posted vacancies yet.</p> : <>
          {myProfile && <article className="jobs-my-record-card"><div><strong>{String(myProfile.content.title || "Job-seeker profile")}</strong><span>{myProfile.status} · {myProfile.paymentStatus} · expires {displayDate(myProfile.expiresAt)} · discoverable: {myProfile.discoverable ? "yes" : "no"}</span></div><button className="jobs-button jobs-button-secondary" type="button" onClick={() => startRenewalDraft("seeker_profile", myProfile.content)}>Create free renewal draft</button></article>}
          {myVacancies.map(vacancy => <article className="jobs-my-record-card" key={vacancy.id}><div><strong>{vacancy.title}</strong><span>{vacancy.status} · {vacancy.paymentStatus} · expires {displayDate(vacancy.expiresAt)} · {vacancy.applicationsCount} application(s){vacancy.official ? " · official fee-exempt" : ""}</span></div><div className="jobs-my-record-actions"><button className="jobs-button jobs-button-secondary" type="button" disabled={busy} onClick={() => void viewApplications(vacancy)}>View applications</button><button className="jobs-button jobs-button-secondary" type="button" onClick={() => startRenewalDraft("vacancy", { title: vacancy.title, employerName: vacancy.employerName, location: vacancy.location, description: vacancy.description, skills: vacancy.skills, qualifications: vacancy.qualifications, experience: vacancy.experience, applicationMethods: vacancy.applicationMethods, applicationEmail: vacancy.applicationEmail, applicationPhone: vacancy.applicationPhone, applicationUrl: vacancy.applicationUrl, employmentType: vacancy.employmentType, workplaceArrangement: vacancy.workplaceArrangement, salaryMin: vacancy.salaryMin ?? "", salaryMax: vacancy.salaryMax ?? "", salaryDisclosure: vacancy.salaryDisclosure ?? "not_disclosed" })}>Create free renewal draft</button></div></article>)}
        </>}
        <section className="jobs-account-subsection"><h3>Jobs applied for</h3>{signedIn === false ? <p className="jobs-empty">Sign in to view your applications.</p> : appliedJobs.length === 0 ? <p className="jobs-empty">Your submitted applications will appear here.</p> : <div className="jobs-applied-list">{appliedJobs.map(application => <article className="jobs-my-record-card" key={application.id}><div><strong>{application.title}</strong><span>{application.employerName ? application.employerName + " · " : ""}{application.location || "Ghana"} · Applied {displayDate(application.createdAt)} · Status: {application.status}</span></div><span className="jobs-workplace">{application.vacancyStatus === "published" ? "Listing published" : "Listing unavailable"}</span></article>)}</div>}</section>
        {selectedMyVacancy && <div className="jobs-my-applications"><h3>Applications for {selectedMyVacancy.title}</h3>{myApplications.length === 0 ? <p className="jobs-empty">No applications have been submitted for this vacancy.</p> : myApplications.map(application => <article className="jobs-my-application" key={application.id}>
          <div className="jobs-my-application-heading"><div><strong>{application.applicantContact?.name || "Applicant"}</strong><span>{application.applicantContact?.email || "No email"} · {application.applicantContact?.phone || "No phone"}</span><small>Submitted {displayDate(application.createdAt || undefined)}</small></div><label>Status<select value={application.status} onChange={event => void updateApplicationStatus(application.id, event.target.value)}><option value="submitted">Submitted</option><option value="reviewing">Reviewing</option><option value="shortlisted">Shortlisted</option><option value="interview">Interview</option><option value="rejected">Rejected</option><option value="hired">Hired</option></select></label></div>
          <p>{application.coverLetter}</p><strong>{String(application.applicantProfile.headline || "Candidate profile")}</strong><p>{String(application.applicantProfile.summary || "")}</p>{Array.isArray(application.applicantProfile.skills) && <p className="jobs-candidate-skills">{application.applicantProfile.skills.map(String).join(" · ")}</p>}
          {typeof application.applicantProfile.cvFileId === "string" && <button className="jobs-button jobs-button-secondary" type="button" onClick={() => void downloadApplicantCv(application.applicantProfile.cvFileId as string)}>Download private CV</button>}
        </article>)}</div>}
      </section>}


    </div>
    {mobileLayout && <MobileServicesFooter />}
    <MarketplaceFooter />
    {mobileLayout && <MobileBottomNav signedIn={signedIn === true} />}
  </main>;
}
