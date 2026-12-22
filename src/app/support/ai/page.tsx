"use client";

import { FormEvent, useRef, useState } from "react";
import Link from "next/link";
import { ArrowLeft, Bot, Headphones, Mail, MessageCircle, Send, Sparkles } from "lucide-react";

type ChatMessage = { role: "user" | "assistant"; text: string };

const WHATSAPP_URL = "https://wa.me/233540992581?text=Hello%20Kejetia%20Market%20Support";
const SUPPORT_EMAIL = "support@kejetiaonlinemall.com";

export default function KejetiaAiSupportPage() {
  const [messages, setMessages] = useState<ChatMessage[]>([{
    role: "assistant",
    text: "Hi there! 👋\n\nPlease, I’m Bernice, your friendly Kejetia AI assistant at Kejetia Online Mall. 😊 It’s lovely to have you here!\n\nHow can I help you today? 💛"
  }]);
  const [draft, setDraft] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [language, setLanguage] = useState("en");
  const bottomRef = useRef<HTMLDivElement>(null);

  async function sendMessage(event?: FormEvent) {
    event?.preventDefault();
    const query = draft.trim();
    if (!query || busy) return;
    const history = messages.slice(-6);
    setMessages(previous => [...previous, { role: "user", text: query }]);
    setDraft("");
    setBusy(true);
    setError("");
    try {
      const response = await fetch("/api/search/assistant", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        cache: "no-store",
        body: JSON.stringify({ query, language, history })
      });
      const payload = await response.json().catch(() => ({}));
      if (!response.ok || typeof payload.answer !== "string") {
        throw new Error(typeof payload.error === "string" ? payload.error : "Kejetia AI could not respond right now.");
      }
      setMessages(previous => [...previous, { role: "assistant", text: payload.answer }]);
      window.setTimeout(() => bottomRef.current?.scrollIntoView({ behavior: "smooth", block: "end" }), 50);
    } catch (reason) {
      const message = reason instanceof Error ? reason.message : "Kejetia AI is temporarily unavailable.";
      setError(message);
      setMessages(previous => [...previous, { role: "assistant", text: "I couldn’t complete that answer just now. If this is a technical problem, account access issue, payment concern, or something that needs a team member, please contact our support team directly using WhatsApp or email below." }]);
    } finally {
      setBusy(false);
    }
  }

  const quickQuestions = [
    "How do I find a product?",
    "I’m having a technical problem",
    "How do I contact a vendor?"
  ];

  return (
    <main style={{ minHeight: "100vh", background: "#f7f7f7", padding: "24px 14px 40px", color: "#252525" }}>
      <div style={{ maxWidth: 760, margin: "0 auto" }}>
        <Link href="/" style={{ display: "inline-flex", alignItems: "center", gap: 7, color: "#555", textDecoration: "none", fontSize: 13, marginBottom: 16 }}>
          <ArrowLeft size={16} /> Back to Kejetia Market
        </Link>
        <section style={{ overflow: "hidden", border: "1px solid #e7e7e7", borderRadius: 12, background: "#fff", boxShadow: "0 8px 28px rgba(0,0,0,.06)" }}>
          <header style={{ background: "#F36F21", color: "#202124", padding: "18px 20px", display: "flex", alignItems: "center", gap: 12 }}>
            <span style={{ display: "grid", placeItems: "center", width: 42, height: 42, borderRadius: 10, background: "rgba(255,255,255,.18)" }}><Bot size={23} /></span>
            <div style={{ flex: 1 }}>
              <h1 style={{ margin: 0, fontSize: 19, fontWeight: 600 }}>Kejetia AI Support</h1>
              <p style={{ margin: "4px 0 0", fontSize: 12, opacity: .95 }}>Ask a question and get guided help</p>
            </div>
            <Sparkles size={20} />
          </header>
          <div style={{ padding: "14px 18px", borderBottom: "1px solid #eee", display: "flex", alignItems: "center", justifyContent: "space-between", gap: 12 }}>
            <span style={{ fontSize: 12, color: "#666" }}>Choose your response language</span>
            <select aria-label="Response language" value={language} onChange={event => setLanguage(event.target.value)} style={{ border: "1px solid #ddd", borderRadius: 6, padding: "7px 9px", background: "#fff", color: "#333", fontSize: 12 }}>
              <option value="en">English</option><option value="tw">Asante Twi</option><option value="fr">Français</option>
            </select>
          </div>
          <div aria-live="polite" style={{ padding: 18, minHeight: 270, maxHeight: 480, overflowY: "auto", display: "flex", flexDirection: "column", gap: 12 }}>
            <style>{`@keyframes kejetiaTypingBounce { 0%, 60%, 100% { transform: translateY(0); opacity: .55; } 30% { transform: translateY(-6px); opacity: 1; } } .kejetia-typing-dot { animation: kejetiaTypingBounce 900ms ease-in-out infinite; } @media (prefers-reduced-motion: reduce) { .kejetia-typing-dot { animation: none !important; } }`}</style>
            {messages.map((message, index) => <div key={index} style={{ alignSelf: message.role === "user" ? "flex-end" : "flex-start", maxWidth: "88%", padding: "11px 13px", borderRadius: message.role === "user" ? "12px 12px 3px 12px" : "12px 12px 12px 3px", background: message.role === "user" ? "#fff0e6" : "#f3f4f6", color: "#292929", fontSize: 14, lineHeight: 1.55, whiteSpace: "pre-wrap" }}>{message.text}</div>)}
            {busy && <div role="status" aria-label="Bernice is typing" style={{ display: "inline-flex", alignItems: "center", gap: 9, alignSelf: "flex-start", width: "fit-content", padding: "11px 13px", borderRadius: "12px 12px 12px 3px", background: "#f3f4f6", color: "#555", fontSize: 13 }}>
              <span aria-hidden="true" style={{ display: "inline-flex", alignItems: "center", gap: 4 }}>
                {[0, 1, 2].map(dot => <span key={dot} className="kejetia-typing-dot" style={{ width: 7, height: 7, borderRadius: "50%", background: "#F36F21", display: "inline-block", animationDelay: `${dot * 150}ms` }} />)}
              </span>
              <span>Bernice is typing…</span>
            </div>}
            <div ref={bottomRef} />
          </div>
          {messages.length === 1 && <div style={{ display: "flex", flexWrap: "wrap", gap: 8, padding: "0 18px 16px" }}>
            {quickQuestions.map(question => <button type="button" key={question} onClick={() => setDraft(question)} style={{ background: "#fff", border: "1px solid #e5e5e5", borderRadius: 20, padding: "8px 11px", fontSize: 12, color: "#555", cursor: "pointer" }}>{question}</button>)}
          </div>}
          <form onSubmit={sendMessage} style={{ padding: 14, borderTop: "1px solid #eee", display: "flex", gap: 9, alignItems: "center" }}>
            <input aria-label="Ask Kejetia AI a question" value={draft} onChange={event => setDraft(event.target.value)} placeholder="Type your question…" maxLength={600} style={{ flex: 1, minWidth: 0, border: "1px solid #ddd", borderRadius: 8, padding: "12px 13px", fontSize: 14, outlineColor: "#F36F21" }} />
            <button type="submit" disabled={busy || draft.trim().length < 2} aria-label="Send question" style={{ display: "inline-flex", alignItems: "center", justifyContent: "center", gap: 7, border: 0, borderRadius: 8, background: busy || draft.trim().length < 2 ? "#f5b18b" : "#F36F21", color: "#202124", padding: "12px 15px", cursor: busy ? "wait" : "pointer", fontSize: 13 }}><Send size={16} /> Ask</button>
          </form>
          {error && <p role="status" style={{ margin: "0 18px 14px", fontSize: 12, color: "#202124" }}>{error}</p>}
        </section>
        <section style={{ marginTop: 14, padding: 16, border: "1px solid #e8e8e8", borderRadius: 10, background: "#fff" }}>
          <h2 style={{ margin: "0 0 5px", fontSize: 14, fontWeight: 600 }}>Need a human to help?</h2>
          <p style={{ margin: "0 0 12px", fontSize: 12, lineHeight: 1.5, color: "#666" }}>For technical errors, account access, payment concerns, or issues that need staff intervention, contact our team directly.</p>
          <div style={{ display: "flex", flexWrap: "wrap", gap: 9 }}>
            <a href={WHATSAPP_URL} target="_blank" rel="noreferrer" style={{ display: "inline-flex", alignItems: "center", gap: 7, background: "#FFF4ED", color: "#202124", border: "1px solid #F36F21", borderRadius: 7, padding: "9px 12px", fontSize: 13, textDecoration: "none" }}><MessageCircle size={16} /> Chat on WhatsApp</a>
            <a href={`mailto:${SUPPORT_EMAIL}?subject=Kejetia%20Market%20Support`} style={{ display: "inline-flex", alignItems: "center", gap: 7, background: "#fff", color: "#444", border: "1px solid #ddd", borderRadius: 7, padding: "9px 12px", fontSize: 13, textDecoration: "none" }}><Mail size={16} /> Email support</a>
          </div>
          <p style={{ margin: "10px 0 0", fontSize: 11, color: "#777", display: "flex", alignItems: "center", gap: 6 }}><Headphones size={13} /> {SUPPORT_EMAIL}</p>
        </section>

      </div>
    </main>
  );
}
