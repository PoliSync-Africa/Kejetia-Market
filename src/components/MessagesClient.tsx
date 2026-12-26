"use client";

import Link from "next/link";
import { FormEvent, useCallback, useEffect, useState } from "react";

type Message = { id: string; senderId: string; text: string; createdAt: string };
type Conversation = { id: string; productId: string; productName: string; buyerId?: string; sellerId?: string };
type InboxItem = { id: string; productId: string; productName: string; otherPartyName: string; lastMessagePreview: string; updatedAt: string; unreadCount: number };

export default function MessagesClient() {
  const [items, setItems] = useState<InboxItem[]>([]);
  const [conversation, setConversation] = useState<Conversation | null>(null);
  const [messages, setMessages] = useState<Message[]>([]);
  const [product, setProduct] = useState<{ id: string; name: string } | null>(null);
  const [productId, setProductId] = useState("");
  const [conversationId, setConversationId] = useState("");
  const [currentUserId, setCurrentUserId] = useState("");
  const [draft, setDraft] = useState("");
  const [loading, setLoading] = useState(true);
  const [sending, setSending] = useState(false);
  const [authRequired, setAuthRequired] = useState(false);
  const [error, setError] = useState("");
  const [returnTo, setReturnTo] = useState("/messages");

  const load = useCallback(async (query: string) => {
    setLoading(true);
    setError("");
    try {
      const response = await fetch("/api/messages" + query, { cache: "no-store" });
      const data = await response.json().catch(() => ({}));
      if (response.status === 401) {
        setAuthRequired(true);
        setItems([]);
        setMessages([]);
        return;
      }
      if (!response.ok) throw new Error(data.error || "Messages could not be loaded.");
      setAuthRequired(false);
      setCurrentUserId(String(data.currentUserId || ""));
      setItems(Array.isArray(data.items) ? data.items : []);
      setConversation(data.conversation || null);
      setMessages(Array.isArray(data.messages) ? data.messages : []);
      setProduct(data.product || null);
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Messages could not be loaded.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    setReturnTo(window.location.pathname + window.location.search);
    const params = new URLSearchParams(window.location.search);
    const product = params.get("productId") || "";
    const conversation = params.get("conversationId") || "";
    const suggestion = params.get("suggestion") || "";
    setProductId(product);
    setConversationId(conversation);
    if (suggestion && product && !conversation) setDraft(suggestion.slice(0, 2000));
    void load(conversation ? "?conversationId=" + encodeURIComponent(conversation) : product ? "?productId=" + encodeURIComponent(product) : "");
  }, [load]);

  async function openConversation(id: string) {
    setConversationId(id);
    setProductId("");
    window.history.replaceState(null, "", "/messages?conversationId=" + encodeURIComponent(id));
    await load("?conversationId=" + encodeURIComponent(id));
  }

  async function sendMessage(event: FormEvent) {
    event.preventDefault();
    const text = draft.trim();
    if (!text || sending || text.length > 2000) return;
    setSending(true);
    setError("");
    try {
      const body = conversationId ? { conversationId, text } : { productId, text };
      const response = await fetch("/api/messages", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
        cache: "no-store"
      });
      const data = await response.json().catch(() => ({}));
      if (response.status === 401) {
        setAuthRequired(true);
        return;
      }
      if (!response.ok) throw new Error(data.error || "Your message could not be sent.");
      setCurrentUserId(String(data.currentUserId || currentUserId));
      setConversation(data.conversation || null);
      setConversationId(String(data.conversation?.id || conversationId));
      setProductId("");
      setProduct(data.conversation ? { id: data.conversation.productId, name: data.conversation.productName } : product);
      const nextId = String(data.conversation?.id || conversationId);
      if (nextId) window.history.replaceState(null, "", "/messages?conversationId=" + encodeURIComponent(nextId));
      if (data.message) setMessages(current => [...current, data.message as Message]);
      setDraft("");
      void load(nextId ? "?conversationId=" + encodeURIComponent(nextId) : "");
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Your message could not be sent.");
    } finally {
      setSending(false);
    }
  }

  const activeProductName = conversation?.productName || product?.name || "Product enquiry";
  return (
    <main className="app-shell" style={{ maxWidth: 1120, margin: "0 auto", padding: "28px 16px 56px" }}>
      <header style={{ marginBottom: 22 }}>
        <span className="section-kicker">OPEN MARKETPLACE</span>
        <h1 style={{ margin: "6px 0" }}>Messages</h1>
        <p className="muted">Ask vendors about availability, product details and collection or delivery. Agree on payment directly with the vendor; Kejetia does not process these purchases.</p>
        {conversationId ? <Link className="button button-soft" href="/messages" style={{ marginTop: 8 }}>Back to all conversations</Link> : null}
      </header>
      {authRequired ? (
        <section className="account-card" style={{ padding: 24 }}>
          <h2>Sign in to message a vendor</h2>
          <p>Your conversations are private to their participants.</p>
          <Link className="button button-primary" href={"/account?returnTo=" + encodeURIComponent(returnTo)}>Sign in to continue</Link>
        </section>
      ) : (
        <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(min(100%, 320px), 1fr))", gap: 18, alignItems: "start" }}>
          <aside className="account-card" style={{ padding: 14 }}>
            <h2 style={{ margin: "4px 8px 12px", fontSize: 18 }}>Your conversations</h2>
            {loading && !items.length ? <p className="muted" style={{ padding: 8 }}>Loading conversations…</p> : null}
            {!loading && !items.length ? (conversationId ? <p className="muted" style={{ padding: 8 }}>You are viewing one conversation. <Link href="/messages">Return to all conversations</Link>.</p> : <p className="muted" style={{ padding: 8 }}>No conversations yet. Open a product listing and choose Message a vendor to start one.</p>) : null}
            {items.map(item => (
              <button key={item.id} type="button" onClick={() => void openConversation(item.id)} style={{ display: "block", width: "100%", textAlign: "left", padding: 12, margin: "6px 0", borderRadius: 12, border: conversationId === item.id ? "1px solid #F36F21" : "1px solid #e7e7e7", background: conversationId === item.id ? "#fff5ed" : "#fff", color: "#171717", cursor: "pointer" }}>
                <strong style={{ display: "block" }}>{item.productName}</strong>
                <span style={{ display: "block", fontSize: 13, marginTop: 3 }}>{item.otherPartyName}{item.unreadCount ? " · " + item.unreadCount + " unread" : ""}</span>
                <span className="muted" style={{ display: "block", fontSize: 12, marginTop: 5, overflowWrap: "anywhere" }}>{item.lastMessagePreview}</span>
              </button>
            ))}
          </aside>
          <section className="account-card" style={{ padding: 18, minWidth: 0 }}>
            <h2 style={{ marginTop: 0, fontSize: 19 }}>{activeProductName}</h2>
            {error ? <p role="alert" className="form-message form-message-error">{error}</p> : null}
            {loading ? <p role="status" className="muted">Loading messages…</p> : null}
            {!loading && !conversation && !productId && !product ? <p className="muted">Select a conversation to read and reply.</p> : null}
            {!loading && conversation && messages.length === 0 ? <p className="muted">Send the first message in this conversation.</p> : null}
            <div aria-live="polite" style={{ display: "grid", gap: 10, margin: "14px 0", maxHeight: 440, overflowY: "auto" }}>
              {messages.map(message => {
                const own = message.senderId === currentUserId;
                return <div key={message.id} style={{ justifySelf: own ? "end" : "start", maxWidth: "88%", background: own ? "#fff0e5" : "#f4f4f4", borderRadius: 12, padding: "10px 12px", overflowWrap: "anywhere" }}>
                  <p style={{ margin: 0, whiteSpace: "pre-wrap" }}>{message.text}</p>
                  <time className="muted" style={{ display: "block", fontSize: 11, marginTop: 6 }}>{new Date(message.createdAt).toLocaleString("en-GH")}</time>
                </div>;
              })}
            </div>
            {(productId || conversationId) && !loading ? (
              <form onSubmit={sendMessage} style={{ display: "grid", gap: 8 }}>
                <label htmlFor="seller-message-draft"><strong>Your message</strong></label>
                <textarea id="seller-message-draft" value={draft} onChange={event => setDraft(event.target.value.slice(0, 2000))} maxLength={2000} rows={4} required placeholder="Ask a clear question about this listing…" />
                <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 12, flexWrap: "wrap" }}>
                  <small className="muted">{draft.length}/2000 characters. Never share passwords, PINs or verification codes.</small>
                  <button className="button button-primary" type="submit" disabled={sending || !draft.trim()}>{sending ? "Sending…" : "Send message"}</button>
                </div>
              </form>
            ) : null}
          </section>
        </div>
      )}
      <p className="muted" style={{ marginTop: 18, fontSize: 13 }}>For your safety, confirm seller details and agree on payment and delivery directly. Kejetia cannot verify or reverse direct payments.</p>
    </main>
  );
}
