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
          {error && <p role="status" style={{ margin: "0 18px 14px", fontSize: 12, color: "#9a3412" }}>{error}</p>}
        </section>
        <section style={{ marginTop: 14, padding: 16, border: "1px solid #e8e8e8", borderRadius: 10, background: "#fff" }}>
          <h2 style={{ margin: "0 0 5px", fontSize: 14, fontWeight: 600 }}>Need a human to help?</h2>
          <p style={{ margin: "0 0 12px", fontSize: 12, lineHeight: 1.5, color: "#666" }}>For technical errors, account access, payment concerns, or issues that need staff intervention, contact our team directly.</p>
          <div style={{ display: "flex", flexWrap: "wrap", gap: 9 }}>
            <a href={WHATSAPP_URL} target="_blank" rel="noreferrer" style={{ display: "inline-flex", alignItems: "center", gap: 7, background: "#fff7f0", color: "#9a3412", border: "1px solid #fed7aa", borderRadius: 7, padding: "9px 12px", fontSize: 13, textDecoration: "none" }}><MessageCircle size={16} /> Chat on WhatsApp</a>
            <a href={`mailto:${SUPPORT_EMAIL}?subject=Kejetia%20Market%20Support`} style={{ display: "inline-flex", alignItems: "center", gap: 7, background: "#fff", color: "#444", border: "1px solid #ddd", borderRadius: 7, padding: "9px 12px", fontSize: 13, textDecoration: "none" }}><Mail size={16} /> Email support</a>
          </div>
          <p style={{ margin: "10px 0 0", fontSize: 11, color: "#777", display: "flex", alignItems: "center", gap: 6 }}><Headphones size={13} /> {SUPPORT_EMAIL}</p>
        </section>
        <section aria-labelledby="support-faq-heading" style={{ marginTop: 14, padding: 18, border: "1px solid #e8e8e8", background: "#fff" }}>
          <h2 id="support-faq-heading" style={{ margin: "0 0 6px", fontSize: 17, fontWeight: 650 }}>Frequently asked questions</h2>
          <p style={{ margin: "0 0 14px", fontSize: 13, lineHeight: 1.55, color: "#666" }}>Quick answers to common questions about buying, vendors, accounts and staying safe on Kejetia.</p>
          <div style={{ display: "grid", gap: 0 }}>
            {[
              { question: "How do I find a product?", answer: "Use the search bar or browse categories. Check the listing details, photos, price and vendor information, then contact the vendor to confirm availability before arranging a purchase." },
              { question: "How do I contact a vendor?", answer: "Open a product listing and use the available contact options, such as Call, WhatsApp or Message. Agree on the final price, delivery or collection, and payment method directly with the vendor." },
              { question: "Does Kejetia collect payment for marketplace products?", answer: "Marketplace purchases are arranged directly between buyers and vendors. Do not assume Kejetia has collected or can reverse a direct payment. Follow any separate payment flow's own terms if one is explicitly presented." },
              { question: "How can I register as a vendor?", answer: "Open vendor registration, complete the required details and phone verification, and submit your registration for review. Ghana Card information is optional; it should not be needed to submit your application for review." },
              { question: "When does a vendor subscription trial begin?", answer: "The 30-day free trial begins after vendor approval and the first approved listings, according to the vendor subscription terms shown on the platform. Review your vendor account for the applicable plan and renewal details." },
              { question: "What should I do if an item is unavailable or the vendor does not respond?", answer: "Contact the vendor to confirm availability before paying. If you cannot resolve a platform or listing concern, contact Kejetia support and include the listing link and relevant details." },
              { question: "How do I report suspected fraud or a misleading listing?", answer: "Stop the transaction, keep messages and payment records, and contact support@kejetiaonlinemall.com. Never share your password, mobile-money PIN, card security code or payment authorisation code." },
              { question: "What if I cannot sign in or receive an OTP?", answer: "Check that your phone number is correct and can receive SMS, then try again after a short wait. If the issue continues, contact support and tell us the affected account step and the exact error. Never send support your password or OTP." },
              { question: "How do I edit or remove my listing?", answer: "Sign in to your vendor account and open the area where you manage listings. Choose the relevant listing and use the available edit or remove controls. If the controls are missing or an update fails, contact support with the listing link." },
              { question: "What information should a good product listing include?", answer: "Use a clear, accurate title, current price, useful description, genuine photos, condition and relevant specifications. Disclose defects and avoid misleading claims. Only list products you are authorised to sell." },
              { question: "Why is my vendor application still under review?", answer: "Applications may need review before vendor features or listings are approved. Check for notices in your account and make sure required fields and phone verification are complete. Contact support if the status appears stuck or an error prevents you from proceeding." },
              { question: "Can I sell from any region in Ghana?", answer: "Kejetia Online Mall is intended to serve vendors and buyers across Ghana. Select your correct region and location during registration or listing setup, and check the current form options if your location is not available." },
              { question: "How should I arrange delivery or collection?", answer: "Discuss delivery availability, cost, timing and collection details directly with the vendor before you pay. Confirm the exact arrangement in writing and do not assume delivery is included in the listed price." },
              { question: "How can I check whether a product is genuine?", answer: "Ask the vendor for additional photos, proof of purchase or other relevant details where appropriate. Inspect the item before completing a transaction when possible. Be cautious of unusually low prices, pressure to pay quickly or requests to move to suspicious links." },
              { question: "What should I do before sending mobile money to a vendor?", answer: "Confirm the vendor's identity and the agreed product, amount and delivery or collection plan. Verify the recipient name and number in your payment app before approving. Keep your receipt and never disclose your mobile-money PIN or OTP." },
              { question: "Can Kejetia guarantee a vendor's product or transaction?", answer: "Listings and contact tools help buyers connect with vendors, but buyers and vendors arrange marketplace purchases directly. Check product details and agree on terms before paying. Contact support to report suspected misuse of the platform." },
              { question: "How do vendor subscriptions renew?", answer: "Check the plan and renewal information shown in your vendor account. Monthly plans may require manual renewal unless an eligible card subscription and auto-renew option are active. Confirm the amount and renewal date before making a payment." },
              { question: "What happens after the vendor free trial ends?", answer: "Review the subscription plan and price displayed in your account before the trial ends. The applicable charge depends on the current subscription terms and billing period. Contact support if the amount or renewal status looks incorrect." },
              { question: "How do I promote a listing or advertise my business?", answer: "Look for the promotions or advertising options available in your account. Review the campaign duration, price, placement and eligibility before confirming. Advertising tools are separate from direct payments between buyers and vendors." },
              { question: "Why is my promoted listing or advertisement not visible?", answer: "Check the campaign status, scheduled dates, listing eligibility and any review notices in your account. If it should be active but is not appearing, contact support with the campaign or listing reference. Do not pay a third party claiming they can activate it unofficially." },
              { question: "How do I change my phone number or WhatsApp contact?", answer: "Use the account or vendor profile settings available to you and check any verification steps required for a change. Keep your contact information current. If you cannot update it or have lost access to the old number, contact support for guidance." },
              { question: "How do I protect my Kejetia account?", answer: "Use a unique password, secure your email and phone, sign out on shared devices, and never share passwords or verification codes. Avoid logging in through links sent by unknown people. Contact support promptly if you suspect unauthorised access." },
              { question: "Why can't I upload a product photo?", answer: "Check your connection, file type and image size, then try a clear image again. If the upload still fails, note the error and contact support with the device/browser details and listing reference. Do not send passwords or verification codes." },
              { question: "How do I leave feedback about a vendor or listing?", answer: "Use any rating or feedback feature available on the relevant listing or vendor profile, and keep feedback factual and based on your experience. If you believe content violates platform rules, report it to support with the link and a brief explanation." },
              { question: "How do I request help with a payment or refund dispute?", answer: "Because marketplace payments are arranged directly between buyers and vendors, first retain your receipts and messages and contact the vendor to discuss the issue. For suspected fraud or platform-related problems, email support@kejetiaonlinemall.com. Do not send your PIN, OTP or full card details." },
              { question: "Can I use Kejetia in Twi or French?", answer: "The Kejetia AI Support page offers English, Asante Twi and French response-language options. Choose your preferred language from the selector above. Some platform content or vendor listings may still be written in another language." },
              { question: "Is it safe to share my Ghana Card or payment credentials in chat?", answer: "Do not share passwords, mobile-money PINs, OTPs, full payment-card details or identity documents in public listings or ordinary support messages. Provide personal information only through an official platform flow when it is specifically required, and review the privacy notice first." },
              { question: "How do I know a message claiming to be from Kejetia is genuine?", answer: "Be wary of messages asking for a fee to release a sale, requesting your OTP or PIN, or sending unexpected login links. Contact support using the WhatsApp or email details displayed on this official page rather than replying with sensitive information." },
              { question: "What details should I include when reporting a bug?", answer: "Describe what you were trying to do, the page or listing URL, the exact error text, your device/browser and roughly when it happened. A screenshot can help if it contains no private information. Never include passwords, OTPs, PINs or full payment details." }
            ].map((item) => (
              <details key={item.question} style={{ borderTop: "1px solid #eee", padding: "12px 0" }}>
                <summary style={{ cursor: "pointer", fontSize: 14, fontWeight: 600, lineHeight: 1.5, color: "#292929" }}>{item.question}</summary>
                <p style={{ margin: "9px 0 0", fontSize: 13, lineHeight: 1.65, color: "#555" }}>{item.answer}</p>
              </details>
            ))}
          </div>
          <p style={{ margin: "12px 0 0", fontSize: 12, color: "#666" }}>Need more detail? Visit our <Link href="/faq" style={{ color: "#9a3412", textDecoration: "underline" }}>full FAQ page</Link>.</p>
        </section>
      </div>
    </main>
  );
}
