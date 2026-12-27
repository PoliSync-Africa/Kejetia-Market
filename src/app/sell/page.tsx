"use client";

import { ChangeEvent, FormEvent, useCallback, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { ArrowLeft, CheckCircle2, ChevronLeft, ChevronRight, ImagePlus, Camera, Plus, Search, Store, Trash2 } from "lucide-react";
import { prepareImageFileForUpload } from "@/lib/image-client";
import { formatGhanaMobileInput } from "@/lib/ghana-mobile";
import { MARKETPLACE_CATEGORY_NAMES } from "@/lib/category-taxonomy.mjs";
import "./personal-listings.css";

type ListingStatus = "active" | "pending_review" | "draft" | "paused" | "sold" | "rejected" | string;
type Listing = { _id: string; name?: string; category?: string; price?: number; status?: ListingStatus; images?: string[]; image?: string; updatedAt?: string; draft?: boolean };
type Profile = { storeName?: string; storeSlug?: string; phone?: string; whatsappPhone?: string; region?: string; townCity?: string };
type StatusFilter = "All" | "Ready" | "Drafts" | "Paused" | "Sold";
type AdDraft = { name: string; description: string; category: string; price: string; condition: string; images: string[]; phone: string; whatsappPhone: string; region: string; townCity: string };
const REGIONS = ["Ahafo","Ashanti","Bono","Bono East","Central","Eastern","Greater Accra","North East","Northern","Oti","Savannah","Upper East","Upper West","Volta","Western","Western North"];
const EMPTY: AdDraft = { name:"", description:"", category:"", price:"", condition:"Used", images:[], phone:"", whatsappPhone:"", region:"", townCity:"" };
const STEPS = ["Photos", "Details", "Price", "Location & contact", "Review"];
const FILTERS: StatusFilter[] = ["All", "Ready", "Drafts", "Paused", "Sold"];

function statusFor(item: Listing): StatusFilter {
  if (item.draft || item.status === "draft") return "Drafts";
  if (item.status === "paused" || item.status === "inactive") return "Paused";
  if (item.status === "sold") return "Sold";
  if (item.status === "active") return "Ready";
  return "All";
}
function statusLabel(item: Listing) {
  if (item.draft || item.status === "draft") return "Draft";
  if (item.status === "pending_review") return "Under review";
  if (item.status === "paused" || item.status === "inactive") return "Paused";
  if (item.status === "sold") return "Sold";
  if (item.status === "active") return "Ready";
  return String(item.status || "Unknown").replaceAll("_"," ");
}

function qualityScore(draft: AdDraft) {
  let score = 0;
  if (draft.images.length) score += 30;
  if (draft.name.trim().length >= 8) score += 15;
  if (draft.description.trim().length >= 40) score += 15;
  if (draft.category) score += 10;
  if (Number(draft.price) > 0) score += 10;
  if (draft.condition) score += 5;
  if (draft.region && draft.townCity.trim()) score += 10;
  if (draft.phone.trim()) score += 5;
  return score;
}

export default function SellPage() {
  const [draft, setDraft] = useState<AdDraft>(EMPTY);
  const [items, setItems] = useState<Listing[]>([]);
  const [profile, setProfile] = useState<Profile | null>(null);
  const [authenticated, setAuthenticated] = useState(false);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [message, setMessage] = useState("");
  const [filter, setFilter] = useState<StatusFilter>("All");
  const [search, setSearch] = useState("");
  const [screen, setScreen] = useState<"my-ads" | "post">("my-ads");
  const [step, setStep] = useState(0);
  const [draftId, setDraftId] = useState("");
  const [ageConfirmed, setAgeConfirmed] = useState(false);
  const [autoSaveState, setAutoSaveState] = useState<"idle" | "saving" | "saved" | "error">("idle");
  const [statusBusyId, setStatusBusyId] = useState<string | null>(null);
  const photoInput = useRef<HTMLInputElement>(null);
  const cameraInput = useRef<HTMLInputElement>(null);
  const saveTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const score = useMemo(() => qualityScore(draft), [draft]);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const auth = await fetch("/api/auth/me", { cache:"no-store" });
      const authData = await auth.json().catch(() => ({}));
      if (!auth.ok || authData.authenticated !== true || !["buyer","seller"].includes(authData.user?.role)) {
        window.location.replace("/account?returnTo=%2Fsell&authReason=sell");
        return;
      }
      if (authData.user?.role === "seller" && authData.user?.sellerStatus === "approved") {
        window.location.replace("/seller");
        return;
      }
      if (authData.user?.role === "buyer" && authData.user?.sellerStatus !== "approved") {
        const activation = await fetch("/api/seller/activate", {
          method:"POST", headers:{"Content-Type":"application/json"}, body:JSON.stringify({ mode:"personal" })
        });
        const activationData = await activation.json().catch(() => ({}));
        if (!activation.ok) throw new Error(activationData.error || "Enable selling on this account before posting.");
      }
      setAuthenticated(true);
      const response = await fetch("/api/listings", { cache:"no-store" });
      const data = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(data.error || "Unable to load your ads.");
      setItems(Array.isArray(data.items) ? data.items : []);
      const saved = data.profile as Profile | null;
      setProfile(saved);
      setDraft(current => ({ ...current, phone:current.phone || saved?.phone || authData.user?.phone || "", whatsappPhone:current.whatsappPhone || saved?.whatsappPhone || "", region:current.region || saved?.region || "", townCity:current.townCity || saved?.townCity || "" }));
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "Unable to load your ads.");
    } finally { setLoading(false); }
  }, []);

  useEffect(() => { void load(); }, [load]);
  useEffect(() => {
    if (new URLSearchParams(window.location.search).get("view") === "post") setScreen("post");
  }, []);

  const saveDraft = useCallback(async (value: AdDraft, existingId: string) => {
    if (!value.name.trim() && !value.description.trim() && !value.images.length && !value.category && !value.price) return;
    setAutoSaveState("saving");
    try {
      const response = await fetch("/api/listings", {
        method:"POST", headers:{"Content-Type":"application/json"},
        body:JSON.stringify({ intent:"draft", draftId:existingId, ...value })
      });
      const data = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(data.error || "Draft could not be saved.");
      if (typeof data.draftId === "string") setDraftId(data.draftId);
      setAutoSaveState("saved");
    } catch { setAutoSaveState("error"); }
  }, []);

  useEffect(() => {
    if (!authenticated || uploading || busy) return;
    if (saveTimer.current) clearTimeout(saveTimer.current);
    saveTimer.current = setTimeout(() => { void saveDraft(draft, draftId); }, 900);
    return () => { if (saveTimer.current) clearTimeout(saveTimer.current); };
  }, [draft, draftId, authenticated, uploading, busy, saveDraft]);

  function change<K extends keyof AdDraft>(key: K, value: AdDraft[K]) {
    setDraft(current => ({ ...current, [key]:value }));
  }

  async function uploadFiles(files: FileList | null) {
    if (!files?.length) return;
    const remaining = Math.max(0, 5 - draft.images.length);
    if (!remaining) { setMessage("You can add up to five photos."); return; }
    setUploading(true); setMessage("");
    try {
      const selected = Array.from(files).slice(0, remaining);
      const urls: string[] = [];
      for (const original of selected) {
        const file = await prepareImageFileForUpload(original, "product");
        const form = new FormData();
        form.append("file", file);
        const response = await fetch("/api/uploads", { method:"POST", headers:{"x-upload-purpose":"product"}, body:form });
        const data = await response.json().catch(() => ({}));
        if (!response.ok || typeof data.url !== "string") throw new Error(data.error || "A photo could not be uploaded.");
        urls.push(data.url);
      }
      setDraft(current => ({ ...current, images:[...current.images, ...urls].slice(0,5) }));
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "Photo upload failed.");
    } finally {
      setUploading(false);
      if (photoInput.current) photoInput.current.value = "";
      if (cameraInput.current) cameraInput.current.value = "";
    }
  }

  function removePhoto(url: string) { change("images", draft.images.filter(item => item !== url)); }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (step < 4) { setStep(current => Math.min(4,current+1)); return; }
    if (!ageConfirmed) { setMessage("Confirm that you are at least 21 years old to post this advertisement."); return; }
    if (!draft.images.length) { setStep(0); setMessage("Add at least one photo before submitting."); return; }
    setBusy(true); setMessage("");
    try {
      const response = await fetch("/api/listings", {
        method:"POST", headers:{"Content-Type":"application/json"},
        body:JSON.stringify({ ...draft, price:Number(draft.price), ageConfirmed:true, useShopProfile:false, draftId })
      });
      const data = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(data.error || "Unable to submit your ad.");
      setMessage("Your ad has been submitted for review. It will appear publicly after approval.");
      setDraft(EMPTY); setDraftId(""); setAgeConfirmed(false); setStep(0); setScreen("my-ads");
      await load();
    } catch (error) { setMessage(error instanceof Error ? error.message : "Unable to submit your ad."); }
    finally { setBusy(false); }
  }

  function continueDraft(item: Listing) {
    if (!item.draft) return;
    setDraft({
      name:item.name || "", description:(item as Listing & {description?:string}).description || "",
      category:item.category || "", price:String(item.price || ""), condition:"Used",
      images:Array.isArray(item.images) ? item.images : [], phone:draft.phone, whatsappPhone:draft.whatsappPhone,
      region:draft.region, townCity:draft.townCity
    });
    setDraftId(item._id); setStep(0); setMessage("Draft loaded. Continue editing your ad.");
    window.scrollTo({ top:0, behavior:"smooth" });
  }

  async function updateStatus(item: Listing, status: "active" | "paused" | "sold") {
    setStatusBusyId(item._id); setMessage("");
    try {
      const response = await fetch("/api/listings", { method:"PATCH", headers:{"Content-Type":"application/json"}, body:JSON.stringify({ listingId:item._id, status }) });
      const data = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(data.error || "Ad status could not be updated.");
      setItems(current => current.map(row => row._id === item._id ? { ...row, status } : row));
    } catch(error) {
      setMessage(error instanceof Error ? error.message : "Ad status could not be updated.");
    } finally { setStatusBusyId(null); }
  }

  const visibleItems = items.filter(item => {
    const matchesFilter = filter === "All" || statusFor(item) === filter;
    const matchesSearch = !search.trim() || (item.name || "").toLowerCase().includes(search.trim().toLowerCase());
    return matchesFilter && matchesSearch;
  });

  return <main className="app-page personal-listings-page">
    <div className="app-shell">
      <Link href="/" className="back-link"><ArrowLeft size={16}/> Kejetia Online Mall</Link>
      <header className="page-title">
        <div><span className="section-kicker">ONE KEJETIA ACCOUNT</span><h1>{screen === "post" ? "Post an ad" : "My Ads"}</h1><p>{screen === "post" ? "Start with photos. You can post as yourself without registering a shop." : "Manage your personal advertisements. Post as yourself immediately; a public shop is optional."}</p></div>
        {screen === "my-ads" && <button type="button" className="button button-primary" onClick={() => { setStep(0); setScreen("post"); window.scrollTo({top:0,behavior:"smooth"}); }}><Plus size={16}/> Post an ad</button>}
      {screen === "post" && <button type="button" className="button button-soft" onClick={() => setScreen("my-ads")}>Back to My Ads</button>}
      {profile?.storeName && <span className="account-role"><Store size={15}/> {profile.storeName}</span>}
      </header>

      {message && <p className="form-message" role="status">{message}</p>}
      {screen === "post" && authenticated && <section className="dashboard-card personal-ad-composer" aria-labelledby="post-ad-title">
        <div className="personal-ad-composer-heading">
          <div><span className="section-kicker">STEP {step+1} OF 5</span><h2 id="post-ad-title">{STEPS[step]}</h2></div>
          <span className="ad-quality" aria-live="polite"><strong>Ad quality</strong><span>{score}%</span></span>
        </div>
        <div className="ad-step-progress" aria-label={`Step ${step+1} of 5`}><span style={{width:`${((step+1)/5)*100}%`}}/></div>
        <form onSubmit={submit}>
          {step === 0 && <section className="ad-step" aria-label="Photos">
            <p className="muted">Clear photos help people understand what you are advertising. Add up to five.</p>
            <div className="ad-photo-actions">
              <button type="button" className="button button-primary" onClick={() => photoInput.current?.click()} disabled={uploading}><ImagePlus size={17}/> Add photos</button>
              <button type="button" className="button button-soft" onClick={() => cameraInput.current?.click()} disabled={uploading}><Camera size={17}/> Take photo</button>
              <input ref={photoInput} hidden type="file" accept="image/*" multiple onChange={(event:ChangeEvent<HTMLInputElement>) => void uploadFiles(event.target.files)}/>
              <input ref={cameraInput} hidden type="file" accept="image/*" capture="environment" onChange={(event:ChangeEvent<HTMLInputElement>) => void uploadFiles(event.target.files)}/>
            </div>
            {uploading && <p className="muted" role="status">Optimising and uploading photos…</p>}
            <div className="ad-photo-grid">{draft.images.map((url,index) => <figure key={url}><img src={url} alt={`Ad photo ${index+1}`}/><button type="button" aria-label={`Remove photo ${index+1}`} onClick={() => removePhoto(url)}><Trash2 size={15}/></button></figure>)}</div>
            <small className="muted">{draft.images.length} of 5 photos added</small>
          </section>}
          {step === 1 && <section className="ad-step"><label>Ad title<input required minLength={3} maxLength={160} value={draft.name} onChange={e => change("name",e.target.value)} placeholder="What are you advertising?"/></label><label>Category<select required value={draft.category} onChange={e => change("category",e.target.value)}><option value="">Choose a category</option>{MARKETPLACE_CATEGORY_NAMES.map(category => <option key={category} value={category}>{category}</option>)}</select></label><label>Description<textarea required minLength={10} maxLength={4000} rows={5} value={draft.description} onChange={e => change("description",e.target.value)} placeholder="Describe the item, condition and important details."/></label><label>Condition<select value={draft.condition} onChange={e => change("condition",e.target.value)}><option>Used</option><option>New</option><option>Refurbished</option></select></label></section>}
          {step === 2 && <section className="ad-step"><label>Price (GH₵)<input required type="number" min="0.01" max="1000000000" step="0.01" value={draft.price} onChange={e => change("price",e.target.value)} placeholder="0.00"/></label><p className="muted">Buyers contact you directly to agree on payment and delivery. Kejetia does not add cart or checkout to this flow.</p></section>}
          {step === 3 && <section className="ad-step"><label>Region<select required value={draft.region} onChange={e => change("region",e.target.value)}><option value="">Choose a region</option>{REGIONS.map(region => <option key={region}>{region}</option>)}</select></label><label>Town or city<input required maxLength={120} value={draft.townCity} onChange={e => change("townCity",e.target.value)} placeholder="Enter your town or city"/></label><label>Phone for calls<input required type="tel" value={draft.phone} onChange={e => change("phone",formatGhanaMobileInput(e.target.value))} placeholder="+233…"/></label><label>WhatsApp number (optional)<input type="tel" value={draft.whatsappPhone} onChange={e => change("whatsappPhone",formatGhanaMobileInput(e.target.value))} placeholder="Leave blank if unavailable"/></label><p className="muted">Your personal name and contact details are shown on this listing unless you later choose a shop identity.</p></section>}
          {step === 4 && <section className="ad-step"><h3>Review your ad</h3><div className="ad-review"><div className="ad-review-photos">{draft.images.slice(0,3).map((url,i)=><img key={url} src={url} alt={`Preview ${i+1}`}/>)}</div><h3>{draft.name || "Your ad title"}</h3><p>{draft.description || "Your description"}</p><strong>GH₵ {Number(draft.price || 0).toLocaleString("en-GH")}</strong><p>{draft.townCity}{draft.region ? `, ${draft.region}` : ""}</p><small>Posted by you · Personal listing</small></div><label className="ad-age-confirm"><input type="checkbox" checked={ageConfirmed} onChange={e => setAgeConfirmed(e.target.checked)}/> I confirm that I am at least 21 years old.</label></section>}
          <div className="ad-step-actions">
            {step > 0 && <button type="button" className="button button-soft" onClick={() => setStep(current => Math.max(0,current-1))}><ChevronLeft size={16}/> Back</button>}
            <span className="autosave-status" role="status">{autoSaveState === "saving" ? "Saving draft…" : autoSaveState === "saved" ? "Draft saved" : autoSaveState === "error" ? "Draft not saved — check connection" : "Drafts save automatically"}</span>
            <button type="submit" className="button button-primary" disabled={busy || uploading}>{busy ? "Submitting…" : step === 4 ? "Submit ad for review" : "Continue"}{step < 4 && <ChevronRight size={16}/>}</button>
          </div>
        </form>
      </section>}

      {screen === "my-ads" && <section className="dashboard-card my-ads-panel" aria-labelledby="my-ads-title">
        <div className="card-heading"><Store aria-hidden="true"/><div><h2 id="my-ads-title">My Ads</h2><p>Manage your personal advertisements from this account.</p></div></div>
        <div className="my-ads-toolbar"><label className="my-ads-search"><Search size={16}/><input value={search} onChange={e => setSearch(e.target.value)} placeholder="Search your ads" aria-label="Search your ads"/></label><Link href="/seller/onboarding?mode=shop" className="button button-soft"><Store size={16}/> Set up a shop <span>Optional</span></Link></div>
        <div className="my-ads-filters" role="tablist" aria-label="Filter ads by status">
          {FILTERS.map(value => <button type="button" role="tab" aria-selected={filter===value} className={filter===value ? "is-active" : ""} key={value} onClick={() => setFilter(value)}>{value}</button>)}
        </div>
        {loading ? <p className="muted" role="status">Loading your ads…</p> : visibleItems.length === 0 ? <div className="my-ads-empty"><p>{search ? "No ads match your search." : "You have not posted any ads yet."}</p><button type="button" className="button button-primary" onClick={() => {setStep(0); setScreen("post"); window.scrollTo({top:0,behavior:"smooth"});}}>Post an ad</button></div> : <div className="my-ads-list">{visibleItems.map(item => <article className="my-ad-row" key={item._id}><div className="my-ad-thumb">{(item.images?.[0] || item.image) ? <img src={item.images?.[0] || item.image} alt=""/> : <ImagePlus size={20}/>}</div><div className="my-ad-copy"><strong>{item.name || "Untitled draft"}</strong><small>{item.category || "Category not selected"} · {item.price ? `GH₵ ${Number(item.price).toLocaleString("en-GH")}` : "Price not set"}</small><span className={`my-ad-status status-${statusFor(item).toLowerCase()}`}>{statusLabel(item)}</span></div>{item.draft ? <button type="button" className="button button-soft" onClick={() => continueDraft(item)}>Continue draft</button> : item.status === "active" ? <div className="my-ad-actions"><button type="button" className="button button-soft" disabled={statusBusyId === item._id} onClick={() => void updateStatus(item,"paused")}>Pause</button><button type="button" className="button button-soft" disabled={statusBusyId === item._id} onClick={() => void updateStatus(item,"sold")}>Mark sold</button></div> : item.status === "paused" ? <div className="my-ad-actions"><button type="button" className="button button-soft" disabled={statusBusyId === item._id} onClick={() => void updateStatus(item,"active")}>Resume</button><button type="button" className="button button-soft" disabled={statusBusyId === item._id} onClick={() => void updateStatus(item,"sold")}>Mark sold</button></div> : null}</article>)}</div>}
      </section>}

      {screen === "my-ads" && <section className="dashboard-card personal-shop-prompt"><div><h2>Want a public shop?</h2><p>Shop setup is optional. Your personal ads can be posted without registering a shop.</p></div><Link href="/seller/onboarding?mode=shop" className="button button-soft">Set up a shop <span>Optional</span></Link><button type="button" className="button button-primary" onClick={() => {setStep(0); setScreen("post"); window.scrollTo({top:0,behavior:"smooth"});}}>Post without a shop</button></section>}
      {screen === "my-ads" && <p className="form-message" role="note">New ads are reviewed before publication. There is no buyer cart or checkout in this direct-contact marketplace flow.</p>}
    </div>
  </main>;
}
