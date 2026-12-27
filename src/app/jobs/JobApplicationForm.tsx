"use client";

import { useState } from "react";

export default function JobApplicationForm({ vacancyId }: { vacancyId: string }) {
  const [open, setOpen] = useState(false);
  const [coverLetter, setCoverLetter] = useState("");
  const [additionalNote, setAdditionalNote] = useState("");
  const [step, setStep] = useState(0);
  const [confirmProfile, setConfirmProfile] = useState(false);
  const [confirmPrivacy, setConfirmPrivacy] = useState(false);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");

  async function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setBusy(true); setError(""); setMessage("");
    try {
      const response = await fetch("/api/jobs/" + encodeURIComponent(vacancyId) + "/applications", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "same-origin",
        cache: "no-store",
        body: JSON.stringify({ coverLetter: [coverLetter.trim(), additionalNote.trim() ? "Additional information: " + additionalNote.trim() : ""].filter(Boolean).join("\n\n") })
      });
      const data = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(data.error || "Your application could not be submitted.");
      setMessage("Application submitted. The hirer has been notified.");
      setCoverLetter("");
      setAdditionalNote("");
      setStep(0);
      setConfirmProfile(false);
      setConfirmPrivacy(false);
      setOpen(false);
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "Your application could not be submitted.");
    } finally { setBusy(false); }
  }

  return <div className="jobs-application">
    <button className="jobs-button jobs-button-primary" type="button" onClick={() => { setOpen(value => !value); setError(""); }}>{open ? "Close application" : "Apply on Kejetia"}</button>
    {open && <form className="jobs-application-form" onSubmit={submit}>
      <div className="jobs-wizard-progress" aria-live="polite"><span>Step {step + 1} of 2</span><div><span style={{ width: step === 0 ? "50%" : "100%" }}/></div><strong>{step === 0 ? "Tell the employer about yourself" : "Review before submitting"}</strong></div>
      {step === 0 ? <>
        <label>Cover letter <textarea required minLength={20} maxLength={5000} rows={5} value={coverLetter} onChange={event => setCoverLetter(event.target.value)} placeholder="Explain why your experience fits this role (20–5,000 characters)." /></label>
        <label>Additional information (optional) <textarea maxLength={1200} rows={3} value={additionalNote} onChange={event => setAdditionalNote(event.target.value)} placeholder="Relevant availability, portfolio link or a brief note for the employer." /></label>
        <div className="jobs-editor-actions"><button className="jobs-button jobs-button-primary" type="button" disabled={coverLetter.trim().length < 20} onClick={() => setStep(1)}>Review application <span aria-hidden="true">→</span></button></div>
      </> : <>
        <div className="jobs-application-review"><strong>Your application is ready to review</strong><p>{coverLetter.trim().length} characters in your cover letter{additionalNote.trim() ? " and " + additionalNote.trim().length + " characters of additional information" : ""}.</p><p className="jobs-small-note">Your active job-seeker profile and contact details, cover letter and optional note will be shared with this hirer. The application is private to you and the vacancy owner.</p></div>
        <label className="jobs-checkbox"><input type="checkbox" checked={confirmProfile} onChange={event => setConfirmProfile(event.target.checked)}/> I confirm my job-seeker profile and contact details are current.</label>
        <label className="jobs-checkbox"><input type="checkbox" checked={confirmPrivacy} onChange={event => setConfirmPrivacy(event.target.checked)}/> I understand this application will be shared with the vacancy owner.</label>
        <div className="jobs-editor-actions"><button className="jobs-button jobs-button-secondary" type="button" onClick={() => setStep(0)}>Back</button><button className="jobs-button jobs-button-primary" type="submit" disabled={busy || !confirmProfile || !confirmPrivacy || coverLetter.trim().length < 20}>{busy ? "Submitting…" : "Submit application"}</button></div>
      </>}
    </form>}
    {error && <p className="jobs-alert jobs-alert-error" role="alert">{error}</p>}
    {message && <p className="jobs-alert jobs-alert-success" role="status">{message}</p>}
  </div>;
}
