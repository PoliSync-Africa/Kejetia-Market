"use client";

import { useEffect, useState, type FormEvent } from "react";
import { Mic, Paperclip, Send } from "lucide-react";

const PLACEHOLDERS = [
  "Ask Bernice to help you find a product",
  "How do I contact a vendor?",
  "Help me use Kejetia Online Mall",
  "Mepa wo kyɛw, boa me",
  "Comment puis-je trouver un produit ?",
];

type AIChatInputProps = {
  value: string;
  onChange: (value: string) => void;
  onSubmit: (event?: FormEvent) => void;
  busy?: boolean;
};

export function AIChatInput({ value, onChange, onSubmit, busy = false }: AIChatInputProps) {
  const [active, setActive] = useState(false);
  const [placeholderIndex, setPlaceholderIndex] = useState(0);

  useEffect(() => {
    if (active || value) return;
    const interval = window.setInterval(() => {
      setPlaceholderIndex(index => (index + 1) % PLACEHOLDERS.length);
    }, 3200);
    return () => window.clearInterval(interval);
  }, [active, value]);

  return (
    <form
      onSubmit={onSubmit}
      className={`kejetia-ai-input ${active || value ? "is-active" : ""}`}
      onFocus={() => setActive(true)}
      onBlur={event => {
        if (!event.currentTarget.contains(event.relatedTarget as Node | null) && !value) setActive(false);
      }}
    >
      <button className="kejetia-ai-input-icon" type="button" title="File attachments are not available yet" aria-label="File attachments are not available yet" disabled>
        <Paperclip size={18} />
      </button>
      <div className="kejetia-ai-input-field">
        <input
          aria-label="Ask Kejetia AI a question"
          value={value}
          onChange={event => onChange(event.target.value)}
          placeholder={PLACEHOLDERS[placeholderIndex]}
          maxLength={600}
          autoComplete="off"
        />
      </div>
      <button className="kejetia-ai-input-icon kejetia-ai-input-mic" type="button" title="Voice input is not available yet" aria-label="Voice input is not available yet" disabled>
        <Mic size={18} />
      </button>
      <button
        className="kejetia-ai-send"
        type="submit"
        disabled={busy || value.trim().length < 2}
        aria-label="Send question to Kejetia AI"
        title="Send"
      >
        <Send size={17} />
      </button>
    </form>
  );
}
