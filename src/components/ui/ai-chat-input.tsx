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
    <>
    <style>{`
      .kejetia-ai-input{display:flex;align-items:center;gap:7px;width:100%;min-height:58px;padding:5px 6px;border:1px solid #e5e7eb;border-radius:16px;background:#fff;box-shadow:0 2px 8px rgba(17,24,39,.06);transition:border-color .18s ease,box-shadow .18s ease,transform .18s ease}
      .kejetia-ai-input.is-active{border-color:#ff8b4d;box-shadow:0 0 0 3px rgba(255,90,0,.1),0 7px 22px rgba(17,24,39,.08)}
      .kejetia-ai-input-field{flex:1;min-width:0}.kejetia-ai-input-field input{display:block;width:100%;min-width:0;border:0;outline:0;background:transparent;padding:12px 4px;color:#20242b;font-size:14px;line-height:1.4}.kejetia-ai-input-field input::placeholder{color:#8a9099;opacity:1}
      .kejetia-ai-input-icon,.kejetia-ai-send{display:inline-flex;flex:0 0 auto;align-items:center;justify-content:center;width:42px;height:42px;border:0;border-radius:12px;transition:background .16s ease,color .16s ease;}
      .kejetia-ai-input-icon{background:transparent;color:#646b75}.kejetia-ai-input-icon:not(:disabled){cursor:pointer}.kejetia-ai-input-icon:not(:disabled):hover{background:#f3f4f6}.kejetia-ai-input-icon:disabled{opacity:.42;cursor:not-allowed}
      .kejetia-ai-send{background:#ff5a00;color:#fff;cursor:pointer;box-shadow:0 2px 5px rgba(255,90,0,.2)}.kejetia-ai-send:hover:not(:disabled){background:#c44700}.kejetia-ai-send:disabled{background:#f5b18b;box-shadow:none;cursor:not-allowed}
      .kejetia-ai-send:focus-visible,.kejetia-ai-input-icon:focus-visible{outline:3px solid rgba(255,90,0,.28);outline-offset:2px}
      @media(max-width:480px){.kejetia-ai-input{gap:3px;min-height:54px;padding:4px}.kejetia-ai-input-icon,.kejetia-ai-send{width:38px;height:40px;border-radius:10px}.kejetia-ai-input-field input{font-size:13px;padding-inline:2px}.kejetia-ai-input-mic{display:none}}
      @media(prefers-reduced-motion:reduce){.kejetia-ai-input,.kejetia-ai-input-icon,.kejetia-ai-send{transition:none}}
    `}</style>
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
    </>
  );
}
