"use client";

import { useState } from "react";

export default function JobApplicationForm({ vacancyId }: { vacancyId: string }) {
  const [open, setOpen] = useState(false);
  const [coverLetter, setCoverLetter] = useState("");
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
        body: JSON.stringify({ coverLetter })
      });
      const data = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(data.error || "Your application could not be submitted.");
      setMessage("Application submitted. The employer has been notified.");
      setCoverLetter("");
      setOpen(false);
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "Your application could not be submitted.");
    } finally { setBusy(false); }
  }

  return <div className="jobs-application">
    <button className="jobs-button jobs-button-primary" type="button" onClick={() => { setOpen(value => !value); setError(""); }}>{open ? "Close application" : "Apply on Kejetia"}</button>
    {open && <form className="jobs-application-form" onSubmit={submit}>
      <label>Cover letter <textarea required minLength={20} maxLength={5000} rows={5} value={coverLetter} onChange={event => setCoverLetter(event.target.value)} placeholder="Explain why your experience fits this role (20–5,000 characters)." /></label>
      <p className="jobs-small-note">Your active profile, cover letter and contact details are shared with this employer when you apply. Your application is private to you and the vacancy owner.</p>
      <button className="jobs-button jobs-button-primary" type="submit" disabled={busy || coverLetter.trim().length < 20}>{busy ? "Submitting…" : "Submit application"}</button>
    </form>}
    {error && <p className="jobs-alert jobs-alert-error" role="alert">{error}</p>}
    {message && <p className="jobs-alert jobs-alert-success" role="status">{message}</p>}
  </div>;
}
