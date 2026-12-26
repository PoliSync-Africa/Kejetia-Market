"use client";

import { FormEvent, useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { ArrowLeft, CheckCircle2, Store } from "lucide-react";
import { MARKETPLACE_CATEGORY_NAMES } from "@/lib/category-taxonomy.mjs";

type Listing = { _id?: string; name?: string; category?: string; price?: number; status?: string; sellerMode?: string };
type Profile = { storeName?: string; storeSlug?: string; description?: string; phone?: string; whatsappPhone?: string; region?: string; townCity?: string };
type Leads = { periods: Record<"7d" | "30d" | "90d", { views: number; callClicks: number; whatsappClicks: number; messageClicks: number; totalContactClicks: number }>; byProduct: Array<{ productId: string; productName: string; views: number; callClicks: number; whatsappClicks: number; messageClicks: number; totalContactClicks: number; contactRate: number }>; note: string };
type Draft = { name: string; description: string; category: string; price: string; phone: string; whatsappPhone: string; region: string; townCity: string; imageUrl: string; storeName: string; storeDescription: string };
const REGIONS = ["Ahafo", "Ashanti", "Bono", "Bono East", "Central", "Eastern", "Greater Accra", "North East", "Northern", "Oti", "Savannah", "Upper East", "Upper West", "Volta", "Western", "Western North"];
const EMPTY: Draft = { name: "", description: "", category: "", price: "", phone: "", whatsappPhone: "", region: "", townCity: "", imageUrl: "", storeName: "", storeDescription: "" };

export default function SellPage() {
  const [draft, setDraft] = useState<Draft>(EMPTY);
  const [items, setItems] = useState<Listing[]>([]);
  const [profile, setProfile] = useState<Profile | null>(null);
  const [useShopProfile, setUseShopProfile] = useState(false);
  const [ageConfirmed, setAgeConfirmed] = useState(false);
  const [leads, setLeads] = useState<Leads | null>(null);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const [authenticated, setAuthenticated] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const auth = await fetch("/api/auth/me", { cache: "no-store" });
      const authData = await auth.json().catch(() => ({}));
      if (!auth.ok || authData.authenticated !== true || !["buyer", "seller"].includes(authData.user?.role)) {
        window.location.replace("/account?returnTo=%2Fsell&authReason=sell");
        return;
      }
      if (authData.user?.role === "seller" && authData.user?.sellerStatus === "approved") {
        window.location.replace("/seller");
        return;
      }
      setAuthenticated(true);
      const response = await fetch("/api/listings", { cache: "no-store" });
      const data = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(data.error || "Unable to load your listings.");
      setItems(Array.isArray(data.items) ? data.items : []);
      setLeads(data.leads && data.leads.periods ? data.leads as Leads : null);
      const saved = data.profile as Profile | null;
      setProfile(saved);
      setDraft(current => ({
        ...current,
        phone: current.phone || saved?.phone || authData.user?.phone || "",
        whatsappPhone: current.whatsappPhone || saved?.whatsappPhone || "",
        region: current.region || saved?.region || "",
        townCity: current.townCity || saved?.townCity || "",
        storeName: current.storeName || saved?.storeName || "",
        storeDescription: current.storeDescription || saved?.description || ""
      }));
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "Unable to load your listings.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { void load(); }, [load]);

  function change<K extends keyof Draft>(key: K, value: Draft[K]) {
    setDraft(current => ({ ...current, [key]: value }));
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setBusy(true);
    setMessage("");
    try {
      const response = await fetch("/api/listings", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ ...draft, ageConfirmed, useShopProfile, storeName: useShopProfile ? draft.storeName : "", storeDescription: useShopProfile ? draft.storeDescription : "", price: Number(draft.price) })
      });
      const data = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(data.error || "Unable to submit this listing.");
      setMessage("Listing submitted for review. It will appear publicly after approval.");
      setDraft(current => ({ ...EMPTY, phone: current.phone, whatsappPhone: current.whatsappPhone, region: current.region, townCity: current.townCity, storeName: current.storeName, storeDescription: current.storeDescription }));
      await load();
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "Unable to submit this listing.");
    } finally {
      setBusy(false);
    }
  }

  return <main className="app-page">
    <div className="app-shell">
      <Link href="/" className="back-link"><ArrowLeft size={16} /> Kejetia Online Mall</Link>
      <header className="page-title">
        <div><span className="section-kicker">SELL ON KEJETIA</span><h1>Post an ad</h1><p>Use your existing Kejetia account. A shop is optional; without one, your personal display name and listing contact details are used.</p></div>
        {profile?.storeName && <span className="account-role"><Store size={15} /> {profile.storeName}</span>}
      </header>

      {profile?.storeSlug && <p><Link className="button button-soft" href={"/shop/" + profile.storeSlug}>View public shop</Link></p>}
      {message && <p className="form-message" role="status">{message}</p>}
      {authenticated && <section className="dashboard-card">
        <div className="card-heading"><Store aria-hidden="true" /><div><h2>Listing details</h2><p>Buyers contact you directly by phone, WhatsApp or Kejetia Messages. All new listings are reviewed before publication.</p></div></div>
        <form className="form-grid" onSubmit={submit}>
          <label>Ad title<input required maxLength={160} value={draft.name} onChange={e => change("name", e.target.value)} /></label>
          <label>Category<select required value={draft.category} onChange={e => change("category", e.target.value)}><option value="">Choose a category</option>{MARKETPLACE_CATEGORY_NAMES.map(category => <option key={category} value={category}>{category}</option>)}</select></label>
          <label>Description<textarea required rows={4} maxLength={4000} value={draft.description} onChange={e => change("description", e.target.value)} /></label>
          <label>Price (GH₵)<input required type="number" min="0.01" max="1000000000" step="0.01" value={draft.price} onChange={e => change("price", e.target.value)} /></label>
          <label>Photo URL (optional)<input type="url" maxLength={2048} placeholder="https://…" value={draft.imageUrl} onChange={e => change("imageUrl", e.target.value)} /></label>
          <div className="detail-form-note"><strong>Your contact and location</strong><small>Call number is required. WhatsApp is optional and remains separate unless you enter the same number.</small></div>
          <label>Call number<input required type="tel" maxLength={40} placeholder="+233…" value={draft.phone} onChange={e => change("phone", e.target.value)} /></label>
          <label>WhatsApp number (optional)<input type="tel" maxLength={40} placeholder="+233…" value={draft.whatsappPhone} onChange={e => change("whatsappPhone", e.target.value)} /></label>
          <label>Region<select required value={draft.region} onChange={e => change("region", e.target.value)}><option value="">Choose a region</option>{REGIONS.map(region => <option key={region} value={region}>{region}</option>)}</select></label>
          <label>Town or city<input required maxLength={120} value={draft.townCity} onChange={e => change("townCity", e.target.value)} /></label>
          <details className="detail-form-note">
            <summary>Set up a shop (optional)</summary>
            <p>Use a shop name and description for your public shop identity. Leave this option off to post as an individual, even if you have a saved shop profile.</p>
            <label><input type="checkbox" checked={useShopProfile} onChange={e => setUseShopProfile(e.target.checked)} /> Use my shop profile on this listing</label>
            <label>Shop name<input maxLength={120} value={draft.storeName} onChange={e => change("storeName", e.target.value)} /></label>
            <label>Shop description<textarea rows={3} maxLength={1000} value={draft.storeDescription} onChange={e => change("storeDescription", e.target.value)} /></label>
          </details>
          <label><input type="checkbox" required checked={ageConfirmed} onChange={e => setAgeConfirmed(e.target.checked)} /> I confirm that I am at least 21 years old.</label>
          <button className="button button-primary" type="submit" disabled={busy}>{busy ? "Submitting…" : "Submit listing for review"}</button>
        </form>
      </section>}

      <section className="dashboard-card" aria-labelledby="personal-listing-insights">
        <div className="card-heading"><CheckCircle2 aria-hidden="true" /><div><h2 id="personal-listing-insights">Listing views &amp; contacts</h2><p>Account-scoped activity for listings you own, over the last 30 days.</p></div></div>
        {leads ? <><div className="form-grid">
          <article className="loading-card"><small>Listing views</small><h3>{leads.periods["30d"].views.toLocaleString("en-GH")}</h3></article>
          <article className="loading-card"><small>Call clicks</small><h3>{leads.periods["30d"].callClicks.toLocaleString("en-GH")}</h3></article>
          <article className="loading-card"><small>WhatsApp taps</small><h3>{leads.periods["30d"].whatsappClicks.toLocaleString("en-GH")}</h3></article>
          <article className="loading-card"><small>Message enquiries</small><h3>{leads.periods["30d"].messageClicks.toLocaleString("en-GH")}</h3></article>
        </div><p className="form-message" role="note">{leads.note}</p></> : <p className="muted">Listing metrics are not available yet.</p>}
      </section>

      <section className="dashboard-card">
        <div className="card-heading"><CheckCircle2 aria-hidden="true" /><div><h2>Your listings</h2><p>Review status is shown here. Only approved listings appear on the public marketplace.</p></div></div>
        {loading ? <p className="muted" role="status">Loading your listings…</p> : items.length === 0 ? <p className="muted">You have not submitted any listings yet.</p> : <div className="inventory-table">{items.map((item, index) => {
          const metric = leads?.byProduct?.find(row => row.productId === item._id);
          return <article className="seller-order-row" key={item._id || index}>
            <strong>{item.name || "Untitled listing"}</strong>
            <small>{item.category || "Category pending"} · GH₵ {Number(item.price || 0).toLocaleString("en-GH")}</small>
            <small>Last 30 days: {metric?.views ?? 0} views · {metric?.callClicks ?? 0} calls · {metric?.whatsappClicks ?? 0} WhatsApp taps · {metric?.messageClicks ?? 0} messages</small>
            <span className="seller-order-status">{String(item.status || "unknown").replaceAll("_", " ")}</span>
          </article>;
        })}</div>}
      </section>
      <div className="form-actions" style={{ display: "flex", flexWrap: "wrap", gap: 12 }}>
        <Link href="/seller/direct-deals" className="button button-soft">Open Direct Deals</Link>
        <Link href="/messages" className="button button-soft">Open Messages</Link>
      </div>
      <p className="form-message" role="note">No cart, checkout, payout account or mandatory Ghana Card verification is required to submit a personal listing. Do not share sensitive identity documents in listing descriptions.</p>
    </div>
  </main>;
}
