"use client";

import { useCallback, useEffect, useState } from "react";
import { BriefcaseBusiness, CheckCircle2, Clock3, RefreshCw, ShieldCheck, XCircle } from "lucide-react";

type OfficialVacancy = {
  id: string; title: string; employerName: string; location: string; employmentType: string;
  description: string; status: string; paymentStatus: string; publishedAt?: string; expiresAt?: string;
  reviewNote?: string;
};

export default function JobsModerationClient() {
  const [items, setItems] = useState<OfficialVacancy[]>([]);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");
  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [duties, setDuties] = useState("");
  const [location, setLocation] = useState("Ghana");
  const [employmentType, setEmploymentType] = useState("full-time");
  const [workplaceArrangement, setWorkplaceArrangement] = useState("on-site");
  const [skills, setSkills] = useState("");
  const [qualifications, setQualifications] = useState("");
  const [experience, setExperience] = useState("");
  const [salaryDisclosure, setSalaryDisclosure] = useState("not_disclosed");
  const [salaryMin, setSalaryMin] = useState("");
  const [salaryMax, setSalaryMax] = useState("");
  const [benefits, setBenefits] = useState("");
  const [hours, setHours] = useState("");
  const [contractType, setContractType] = useState("");
  const [deadline, setDeadline] = useState("");
  const [applicationMethods, setApplicationMethods] = useState<string[]>(["kejetia"]);
  const [applicationUrl, setApplicationUrl] = useState("");
  const [applicationEmail, setApplicationEmail] = useState("");
  const [applicationPhone, setApplicationPhone] = useState("");
  const [showApplicationContact, setShowApplicationContact] = useState(false);
  const [reason, setReason] = useState("");

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const response = await fetch("/api/super-admin/jobs", { cache: "no-store" });
      const data = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(data.error || "Official vacancy queue could not be loaded. Complete recent MFA verification and retry.");
      setItems(Array.isArray(data.items) ? data.items : []);
    } catch (reason) { setError(reason instanceof Error ? reason.message : "Queue unavailable."); }
    finally { setLoading(false); }
  }, []);

  useEffect(() => { void load(); }, [load]);

  function toggleMethod(method: string, checked: boolean) {
    setApplicationMethods(current => checked ? [...new Set([...current, method])] : current.filter(item => item !== method));
  }

  async function createOfficial(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setBusy(true); setError(""); setMessage("");
    try {
      const response = await fetch("/api/super-admin/jobs", {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          reason,
          content: {
            title, description, duties, location, employmentType, workplaceArrangement, skills,
            qualifications, experience, salaryDisclosure, ...(salaryMin !== "" ? { salaryMin: Number(salaryMin) } : {}), ...(salaryMax !== "" ? { salaryMax: Number(salaryMax) } : {}), benefits, hours, contractType, deadline,
            applicationMethods, applicationUrl, applicationEmail, applicationPhone, showApplicationContact
          }
        })
      });
      const data = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(data.error || "Official vacancy could not be created.");
      setMessage("Official vacancy created for review. No fee was charged; it is not public until approved.");
      setTitle(""); setDescription(""); setDuties(""); setSkills(""); setQualifications(""); setExperience(""); setSalaryDisclosure("not_disclosed"); setSalaryMin(""); setSalaryMax(""); setBenefits(""); setHours(""); setContractType(""); setDeadline(""); setReason("");
      await load();
    } catch (reason) { setError(reason instanceof Error ? reason.message : "Official vacancy could not be created."); }
    finally { setBusy(false); }
  }

  async function moderate(item: OfficialVacancy, action: "approve" | "reject" | "pause" | "close") {
    const reason = window.prompt("Required reason for " + action + " (at least 10 characters):");
    if (reason === null) return;
    if (reason.trim().length < 10) { setError("Provide a reason of at least 10 characters."); return; }
    setBusy(true); setError(""); setMessage("");
    try {
      const response = await fetch("/api/super-admin/jobs/" + encodeURIComponent(item.id), {
        method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ action, reason })
      });
      const data = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(data.error || "Moderation action failed.");
      setMessage("Official vacancy updated: " + data.status + ".");
      await load();
    } catch (reason) { setError(reason instanceof Error ? reason.message : "Moderation action failed."); }
    finally { setBusy(false); }
  }

  return <main className="official-jobs-admin">
    <header className="official-jobs-admin-header"><div><span>SUPER ADMIN · JOBS & CAREERS</span><h1>Official vacancies & moderation</h1><p>Kejetia-owned vacancies are fee-exempt only when created through this authorised server-side workflow. Every official vacancy still requires validation and moderation.</p></div><button type="button" onClick={() => void load()} disabled={loading || busy}><RefreshCw size={15}/> Refresh queue</button></header>
    {error && <p className="official-admin-alert error" role="alert">{error}</p>}
    {message && <p className="official-admin-alert success" role="status">{message}</p>}
    <section className="official-admin-panel">
      <div className="official-admin-panel-title"><BriefcaseBusiness size={20}/><div><h2>Create official Kejetia vacancy</h2><p>New official vacancies enter Under Review and are not publicly visible until approved.</p></div></div>
      <form onSubmit={createOfficial} className="official-admin-form">
        <label>Job title<input required minLength={3} maxLength={160} value={title} onChange={event => setTitle(event.target.value)} /></label>
        <label>Location<input maxLength={100} value={location} onChange={event => setLocation(event.target.value)} /></label>
        <div className="official-admin-row"><label>Employment type<select value={employmentType} onChange={event => setEmploymentType(event.target.value)}><option value="full-time">Full-time</option><option value="part-time">Part-time</option><option value="contract">Contract</option><option value="temporary">Temporary</option><option value="internship">Internship</option><option value="volunteer">Volunteer</option></select></label><label>Work arrangement<select value={workplaceArrangement} onChange={event => setWorkplaceArrangement(event.target.value)}><option value="on-site">On-site</option><option value="hybrid">Hybrid</option><option value="remote">Remote</option></select></label></div>
        <label>Description<textarea required minLength={20} maxLength={12000} rows={5} value={description} onChange={event => setDescription(event.target.value)} /></label>
        <label>Responsibilities / duties<textarea maxLength={12000} rows={3} value={duties} onChange={event => setDuties(event.target.value)} /></label>
        <label>Skills, comma separated<input value={skills} onChange={event => setSkills(event.target.value)} /></label>
        <label>Qualifications<textarea rows={2} value={qualifications} onChange={event => setQualifications(event.target.value)} /></label>
        <label>Experience<textarea rows={2} value={experience} onChange={event => setExperience(event.target.value)} /></label>
        <div className="official-admin-row"><label>Salary disclosure<select value={salaryDisclosure} onChange={event => setSalaryDisclosure(event.target.value)}><option value="not_disclosed">Not disclosed</option><option value="range">Salary range</option><option value="exact">Exact salary</option></select></label><label>Application deadline<input type="date" value={deadline} onChange={event => setDeadline(event.target.value)} /></label></div>
        {salaryDisclosure === "range" && <div className="official-admin-row"><label>Minimum salary (GH₵)<input type="number" min="0" max="100000000" value={salaryMin} onChange={event => setSalaryMin(event.target.value)} /></label><label>Maximum salary (GH₵)<input type="number" min="0" max="100000000" value={salaryMax} onChange={event => setSalaryMax(event.target.value)} /></label></div>}
        {salaryDisclosure === "exact" && <label>Exact salary (GH₵)<input type="number" min="0" max="100000000" value={salaryMin} onChange={event => setSalaryMin(event.target.value)} /></label>}
        <label>Benefits (optional)<textarea rows={2} value={benefits} onChange={event => setBenefits(event.target.value)} /></label>
        <div className="official-admin-row"><label>Working hours<input value={hours} onChange={event => setHours(event.target.value)} /></label><label>Contract type<input value={contractType} onChange={event => setContractType(event.target.value)} /></label></div>
        <fieldset><legend>Application methods</legend>{[["kejetia","Apply on Kejetia"],["direct","Direct contact"],["external","External application link"]].map(([value,label]) => <label key={value}><input type="checkbox" checked={applicationMethods.includes(value)} onChange={event => toggleMethod(value,event.target.checked)}/>{label}</label>)}
          {applicationMethods.includes("external") && <label>External application URL<input type="url" value={applicationUrl} onChange={event => setApplicationUrl(event.target.value)} placeholder="https://"/></label>}
          {applicationMethods.includes("direct") && <><label>Application email<input type="email" value={applicationEmail} onChange={event => setApplicationEmail(event.target.value)} /></label><label>Application phone<input type="tel" value={applicationPhone} onChange={event => setApplicationPhone(event.target.value)} /></label><label><input type="checkbox" checked={showApplicationContact} onChange={event => setShowApplicationContact(event.target.checked)}/> Publicly display these contact details</label></>}
        </fieldset>
        <label>Reason for creating this official vacancy<input required minLength={10} maxLength={500} value={reason} onChange={event => setReason(event.target.value)} placeholder="Explain why this is an official Kejetia role."/></label>
        <button className="official-admin-submit" type="submit" disabled={busy}>{busy ? "Saving…" : "Create official vacancy for review"}</button>
      </form>
    </section>
    <section className="official-admin-panel">
      <div className="official-admin-panel-title"><ShieldCheck size={20}/><div><h2>Official vacancy queue</h2><p>Approve, reject, pause or close with a recorded reason.</p></div></div>
      {loading ? <p>Loading queue…</p> : items.length === 0 ? <p>No official vacancies have been created.</p> : <div className="official-admin-list">{items.map(item => <article key={item.id} className="official-admin-vacancy"><div><span className={"official-admin-status status-" + item.status}>{item.status.replaceAll("_"," ")}</span><h3>{item.title}</h3><p>{item.location || "Ghana"} · {item.employmentType} · fee {item.paymentStatus}</p><p>{item.description}</p>{item.reviewNote && <small>Last review reason: {item.reviewNote}</small>}</div><div className="official-admin-actions">{item.status === "under_review" && <><button disabled={busy} onClick={() => void moderate(item,"approve")}><CheckCircle2 size={15}/> Approve</button><button disabled={busy} onClick={() => void moderate(item,"reject")}><XCircle size={15}/> Reject</button></>}{item.status === "published" && <><button disabled={busy} onClick={() => void moderate(item,"pause")}><Clock3 size={15}/> Pause</button><button disabled={busy} onClick={() => void moderate(item,"close")}>Close</button></>}{item.status === "paused" && <button disabled={busy} onClick={() => void moderate(item,"close")}>Close</button>}</div></article>)}</div>}
    </section>
  </main>;
}
