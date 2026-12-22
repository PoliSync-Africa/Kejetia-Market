"use client";

import { useCallback, useEffect, useState } from "react";
import { MapPin, Search, UserRound } from "lucide-react";

type Candidate = {
  id: string; headline: string; summary: string; skills: string[];
  qualifications: string; experience: string; location: string; availability: string; expiresAt: string | null;
};

export default function JobCandidateSearch() {
  const [query, setQuery] = useState("");
  const [items, setItems] = useState<Candidate[]>([]);
  const [busy, setBusy] = useState(true);
  const [error, setError] = useState("");
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);

  const load = useCallback(async (q: string, nextPage: number) => {
    setBusy(true); setError("");
    try {
      const params = new URLSearchParams({ q, page: String(nextPage) });
      const response = await fetch("/api/jobs/candidates?" + params, { cache: "no-store" });
      const data = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(data.error || "Candidate profiles could not be loaded.");
      setItems(Array.isArray(data.items) ? data.items : []);
      setTotalPages(Math.max(1, Number(data.pagination?.totalPages || 1)));
      setPage(nextPage);
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "Candidate profiles could not be loaded.");
    } finally { setBusy(false); }
  }, []);

  useEffect(() => { void load("", 1); }, [load]);

  function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    void load(query.trim(), 1);
  }

  return <section className="jobs-listings" id="jobs-candidates">
    <div className="jobs-listings-heading"><div><span className="jobs-section-label">TALENT DIRECTORY</span><h2>Find candidates</h2><p>Only job seekers who explicitly choose to be discoverable and have a current paid profile appear here.</p></div></div>
    <form className="jobs-search" onSubmit={submit}><Search size={19}/><input value={query} onChange={event => setQuery(event.target.value)} placeholder="Search skills, qualifications or location" aria-label="Search candidate profiles"/><button type="submit">Search</button></form>
    {error && <p className="jobs-alert jobs-alert-error" role="alert">{error}</p>}
    {busy ? <p className="jobs-empty">Loading candidate profiles…</p> : items.length === 0 ? <div className="jobs-no-results"><UserRound size={25}/><strong>No discoverable profiles found</strong><p>Try another search. Private or expired profiles are never listed.</p></div> : <div className="jobs-vacancy-grid">{items.map(candidate => <article className="jobs-vacancy-card" key={candidate.id}>
      <span className="jobs-job-type">Job-seeker profile</span><h3>{candidate.headline}</h3><p className="jobs-location"><MapPin size={15}/>{candidate.location}</p>
      {candidate.summary && <p className="jobs-description">{candidate.summary}</p>}
      {candidate.skills.length > 0 && <p className="jobs-candidate-skills">{candidate.skills.join(" · ")}</p>}
      {candidate.qualifications && <p className="jobs-candidate-detail"><strong>Qualifications</strong> {candidate.qualifications}</p>}
      {candidate.experience && <p className="jobs-candidate-detail"><strong>Experience</strong> {candidate.experience}</p>}
      {candidate.availability && <p className="jobs-candidate-detail"><strong>Availability</strong> {candidate.availability}</p>}
      <p className="jobs-small-note">Profile expires {candidate.expiresAt ? new Intl.DateTimeFormat("en-GH", { dateStyle: "medium" }).format(new Date(candidate.expiresAt)) : "not available"}</p>
    </article>)}</div>}
    {!busy && totalPages > 1 && <div className="jobs-pagination"><button className="jobs-button jobs-button-secondary" disabled={page <= 1} onClick={() => void load(query.trim(), page - 1)} type="button">Previous</button><span>Page {page} of {totalPages}</span><button className="jobs-button jobs-button-secondary" disabled={page >= totalPages} onClick={() => void load(query.trim(), page + 1)} type="button">Next</button></div>}
  </section>;
}
