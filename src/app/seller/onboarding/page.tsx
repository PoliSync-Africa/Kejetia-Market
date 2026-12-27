"use client";

import { FormEvent, useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ArrowLeft, Store, UserRound } from "lucide-react";
import { formatGhanaMobileInput } from "@/lib/ghana-mobile";
import "../../seller-registration-responsive.css";

const GHANA_REGIONS = ["Ahafo","Ashanti","Bono","Bono East","Central","Eastern","Greater Accra","North East","Northern","Oti","Savannah","Upper East","Upper West","Volta","Western","Western North"];
type Mode = "personal" | "shop";

export default function SellerOnboardingPage() {
  const router = useRouter();
  const [mode,setMode] = useState<Mode>("shop");
  const [loading,setLoading] = useState(true);
  const [busy,setBusy] = useState(false);
  const [shopName,setShopName] = useState("");
  const [description,setDescription] = useState("");
  const [shopPhone,setShopPhone] = useState("");
  const [shopWhatsapp,setShopWhatsapp] = useState("");
  const [whatsappSameAsPhone,setWhatsappSameAsPhone] = useState(false);
  const [region,setRegion] = useState("");
  const [town,setTown] = useState("");
  const [message,setMessage] = useState("");

  useEffect(() => {
    let active = true;
    async function load() {
      try {
        const response = await fetch("/api/seller/onboard",{cache:"no-store"});
        const data = await response.json().catch(() => ({}));
        if (!active) return;
        if (!response.ok) throw new Error(data.error || "Unable to load your account.");
        setShopName(typeof data.storeName === "string" ? data.storeName : "");
        setDescription(typeof data.description === "string" ? data.description : "");
        setShopPhone(typeof data.shopPhone === "string" ? data.shopPhone : "");
        setShopWhatsapp(typeof data.shopWhatsapp === "string" ? data.shopWhatsapp : "");
        setWhatsappSameAsPhone(data.whatsappSameAsPhone === true);
        setRegion(typeof data.shopRegion === "string" ? data.shopRegion : "");
        setTown(typeof data.shopTown === "string" ? data.shopTown : "");
        if (new URLSearchParams(window.location.search).get("mode") !== "shop") setMode("personal");
        if (data.status === "approved" && data.publishStoreName === true && typeof data.storeName === "string" && data.storeName.trim()) {
          router.replace("/seller");
          return;
        }
      } catch(error) {
        if (active) setMessage(error instanceof Error ? error.message : "Unable to load your account.");
      } finally { if (active) setLoading(false); }
    }
    void load();
    return () => { active = false; };
  },[router]);

  async function postWithoutShop() {
    setBusy(true); setMessage("");
    try {
      const response = await fetch("/api/seller/activate", {
        method:"POST", headers:{"Content-Type":"application/json"}, body:JSON.stringify({ mode:"personal" })
      });
      const data = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(data.error || "Your account could not be enabled for personal selling.");
      router.push("/sell");
    } catch(error) {
      setMessage(error instanceof Error ? error.message : "Your account could not be enabled for personal selling.");
    } finally { setBusy(false); }
  }

  async function submit(event:FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (mode === "shop" && shopName.trim().length < 2) {
      setMessage("Enter a shop name, or choose Post without a shop.");
      return;
    }
    setBusy(true); setMessage("");
    try {
      const response = await fetch("/api/seller/activate",{
        method:"POST",headers:{"Content-Type":"application/json"},
        body:JSON.stringify({
          mode,shopName,description,shopPhone,shopWhatsapp,whatsappSameAsPhone,
          region:mode === "shop" ? region : "",town:mode === "shop" ? town : ""
        })
      });
      const data = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(data.error || "Your selling setup could not be saved.");
      setMessage(data.message || "Your account is ready to sell.");
      router.push("/sell");
    } catch(error) {
      setMessage(error instanceof Error ? error.message : "Your selling setup could not be saved.");
    } finally { setBusy(false); }
  }

  return <main className="app-page account-auth-wallpaper">
    <div className="app-shell">
      <Link href="/sell" className="back-link"><ArrowLeft size={16}/> Back to My Ads</Link>
      <header className="page-title"><div><span className="section-kicker">START SELLING · Sell with your Kejetia account</span><h1>Set up a shop <span className="optional-label">Optional</span></h1><p>Set up a shop (optional). Keep using your existing account. You can post personal ads without setting up a public shop.</p></div></header>
      {message && <p className="form-message" role="status">{message}</p>}
      {loading ? <p className="muted" role="status">Loading your account…</p> : <section className="dashboard-card">
        <div className="selling-mode-options">
          <button type="button" className={mode === "personal" ? "seller-onboarding-choice is-selected" : "seller-onboarding-choice"} aria-pressed={mode === "personal"} onClick={() => setMode("personal")}><UserRound size={20}/><span><strong>Post as yourself</strong><small>Use your personal account name and contact details.</small></span></button>
          <button type="button" className={mode === "shop" ? "seller-onboarding-choice is-selected" : "seller-onboarding-choice"} aria-pressed={mode === "shop"} onClick={() => setMode("shop")}><Store size={20}/><span><strong>Set up a public shop</strong><small>Optional shop name, description and public contact details.</small></span></button>
        </div>
        <form className="form-grid" aria-label="Customer contact options" onSubmit={submit}>
          {mode === "shop" ? <>
            <label>Shop name<input required minLength={2} maxLength={80} value={shopName} onChange={e => setShopName(e.target.value)}/></label>
            <label>Shop description (optional)<textarea rows={3} maxLength={2000} value={description} onChange={e => setDescription(e.target.value)}/></label>
            <label>Shop phone for calls (optional)<input type="tel" pattern="[+]233[0-9]{9}" minLength={13} maxLength={13} value={shopPhone} onChange={e => setShopPhone(formatGhanaMobileInput(e.target.value))} placeholder="+233…"/></label>
            <label className="same-number-choice"><input type="checkbox" checked={whatsappSameAsPhone} onChange={e => setWhatsappSameAsPhone(e.target.checked)}/><span><strong>Use one phone number for both calls and WhatsApp</strong><small>Unchecked by default. Leave WhatsApp separate if you prefer.</small></span></label>
            <label>Shop WhatsApp number (optional)<input type="tel" pattern="[+]233[0-9]{9}" minLength={13} maxLength={13} disabled={whatsappSameAsPhone} value={whatsappSameAsPhone ? shopPhone : shopWhatsapp} onChange={e => setShopWhatsapp(formatGhanaMobileInput(e.target.value))} placeholder="Leave blank if unavailable"/></label>
            <label>Shop region (optional)<select value={region} onChange={e => setRegion(e.target.value)}><option value="">Choose a region</option>{GHANA_REGIONS.map(value => <option key={value}>{value}</option>)}</select></label>
            <label>Town or city (optional)<input value={town} onChange={e => setTown(e.target.value)} maxLength={80}/></label>
            <p className="muted">No bank or MoMo payout details, Ghana Card, identity documents or training are required here. Shop setup is optional. Your account email verification is completed during sign-up. Phone numbers here are optional contact details, not a second account-verification step.</p>
          </> : <p className="muted">You can start posting ads now using your personal identity. Shop setup can be completed later from My Ads.</p>}
          <div className="selling-setup-actions">
            <button type="button" className="button button-soft" onClick={() => void postWithoutShop()} disabled={busy}>Post without a shop</button>
            <button type="submit" className="button button-primary" disabled={busy}>{busy ? "Saving…" : mode === "shop" ? "Save optional shop" : "Continue as yourself"}</button>
          </div>
        </form>
      </section>}
    </div>
  </main>;
}
