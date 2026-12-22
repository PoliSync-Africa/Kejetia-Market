"use client";

import { useState } from "react";
import { BriefcaseBusiness, LoaderCircle, Search, Sparkles } from "lucide-react";

type AssistantReply = { answer: string; searchQuery: string };

export default function JobSearchAssistant({ onSearch }: { onSearch: (query: string) => void }) {
  const [query, setQuery] = useState("");
  const [reply, setReply] = useState<AssistantReply | null>(null);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  async function ask(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setBusy(true); setError(""); setReply(null);
    try {
      const response = await fetch("/api/jobs/assistant", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        cache: "no-store",
        body: JSON.stringify({ query: query.trim() })
      });
      const data = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(data.error || "The Jobs AI assistant is unavailable. Try normal search.");
      setReply({ answer: String(data.answer || ""), searchQuery: String(data.searchQuery || "") });
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "The Jobs AI assistant is unavailable. Try normal search.");
    } finally { setBusy(false); }
  }

  return <section className="jobs-ai-assistant" aria-labelledby="jobs-ai-title">
    <div className="jobs-ai-heading"><span className="jobs-ai-icon"><Sparkles size={19}/></span><div><span className="jobs-section-label">CAREER SEARCH ASSISTANT</span><h2 id="jobs-ai-title">Find jobs that fit your goals</h2><p>Describe your skills, experience, preferred role or location. The assistant can help refine your search.</p></div></div>
    <form className="jobs-ai-form" onSubmit={ask}>
      <label className="jobs-visually-hidden" htmlFor="jobs-ai-query">Describe the job you want</label>
      <input id="jobs-ai-query" value={query} onChange={event => setQuery(event.target.value)} maxLength={600} minLength={3} required placeholder="e.g. Entry-level nursing jobs in Kumasi with hospital experience"/>
      <button type="submit" disabled={busy || query.trim().length < 3}>{busy ? <><LoaderCircle size={16} className="jobs-ai-spinner"/> Thinking…</> : <><Sparkles size={16}/> Ask Jobs AI</>}</button>
    </form>
    {error && <p className="jobs-alert jobs-alert-error" role="alert">{error}</p>}
    {reply && <div className="jobs-ai-reply" role="status"><p>{reply.answer}</p>{reply.searchQuery && <button type="button" className="jobs-button jobs-button-primary" onClick={() => onSearch(reply.searchQuery)}><Search size={15}/> Search: {reply.searchQuery}</button>}</div>}
    <p className="jobs-small-note">AI guidance helps refine keywords; it does not confirm that a vacancy is open. Check each listing for current details.</p>
  </section>;
}
