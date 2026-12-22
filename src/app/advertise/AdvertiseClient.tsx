"use client";

import { FormEvent, useCallback, useEffect, useState } from "react";
import Link from "next/link";
import Image from "next/image";
import AdvertisingTemplateStudio from "./AdvertisingTemplateStudio";
import { AnimatedAnnouncementText } from "@/components/MarketplaceAnnouncementMarquee";
import { ANNOUNCEMENT_FIT_CHARS, normalizeTextAnimation } from "@/lib/kejetia-assist-rules.mjs";
import { useRouter } from "next/navigation";
import { AD_PLACEMENT_RATES, adCtaHref, adCtaLabel, normalizeAdCta, quoteAdCampaign, type AdCtaType } from "@/lib/advertising-rules.mjs";
import { ArrowLeft, BarChart3, Building2, CalendarDays, CheckCircle2, Megaphone, ShieldCheck, Sparkles, Search, Eye, WalletCards, Target, Clock3 } from "lucide-react";

type Application = { _id: string; businessName: string; contactName?: string; email?: string; phone?: string; country: string; category: string; website?: string; registrationNumber?: string; objective?: string; status: string; createdAt: string; reviewNote?: string };
type Campaign = { _id: string; name: string; placement: string; templateId?: string; objective: string; status: string; billingStatus: string; startAt: string; endAt: string; budget?: number | null; creativeUrl?: string; creativeText?: string; textAnimation?: string; boostProductId?: string; destinationUrl?: string; ctaType?: AdCtaType; ctaTarget?: string; reviewNote?: string; performance?: { impressions: number; clicks: number; ctr: number; metricBasis: string } };

const campaignPackages = [
  { id: "sponsored_product", name: "Sponsored product", placement: "sponsored_product", description: "Your product shown among the product cards with a Sponsored tag." },
  { id: "sponsored_search", name: "Sponsored search", placement: "sponsored_search", description: "Shown first when shoppers search for matching words." },
  { id: "homepage_banner", name: "Top carousel text", placement: "top_strip", description: "Text-only message in the homepage top carousel." },
  { id: "category_banner", name: "Category banner", placement: "category_feature", description: "Image-led banner at the top of a relevant category page." },
  { id: "featured_campaign", name: "Homepage spotlight", placement: "homepage_spotlight", description: "A reviewed brand banner between homepage sections." },
  { id: "festival_takeover", name: "Festival takeover", placement: "festival_takeover", description: "Seasonal banner for major sales and festivals." }
];
const ctaChoices: Array<{ value: AdCtaType; label: string; help: string }> = [
  { value: "whatsapp", label: "WhatsApp", help: "Shoppers open a WhatsApp chat with you." },
  { value: "call", label: "Call", help: "Shoppers call your number." },
  { value: "message", label: "Message", help: "Shoppers message you inside Kejetia about one of your live listings." },
  { value: "website", label: "Website", help: "Shoppers open your website or social page." }
];

const placementNames: Record<string,string> = {
  top_strip: "Top media carousel", homepage_spotlight: "Homepage Spotlight", sponsored_search: "Sponsored Search",
  sponsored_product: "Sponsored Product", category_feature: "Category Feature",
  brand_store: "Brand Store Spotlight", festival_takeover: "Festival Takeover",
  deals_coupon: "Deals & Coupons", wholesale_spotlight: "Wholesale Spotlight"
};
const money = (value?: number | null) => value == null ? "Not set" : new Intl.NumberFormat("en-GH",{style:"currency",currency:"GHS"}).format(value);
const toLocalDateTimeInput = (value: string) => { const date = new Date(value); if (Number.isNaN(date.getTime())) return ""; const local = new Date(date.getTime() - date.getTimezoneOffset() * 60000); return local.toISOString().slice(0,16); };
export default function AdvertisePage() {
  const router = useRouter();
  const [form,setForm] = useState({businessName:"",contactName:"",email:"",phone:"",country:"Ghana",category:"Retail / Consumer brand",website:"",registrationNumber:"",objective:"Reach and brand awareness"});
  const [campaign,setCampaign] = useState({name:"",packageId:"homepage_banner",placement:"top_strip",templateId:"hero-sale",objective:"Reach and brand awareness",creativeUrl:"",creativeText:"",textAnimation:"none",destinationUrl:"",ctaType:"whatsapp" as AdCtaType,ctaTarget:"",startAt:"",endAt:"",budget:""});
  const [applications,setApplications] = useState<Application[]>([]);
  const [campaigns,setCampaigns] = useState<Campaign[]>([]);
  const [user,setUser] = useState<{firstName:string;role:string;sellerStatus?:string}|null>(null);
  const [busy,setBusy] = useState(false);
  const [editingCampaignId,setEditingCampaignId] = useState<string|null>(null);
  const [message,setMessage] = useState("");
  const [error,setError] = useState("");
  const [campaignSearch,setCampaignSearch] = useState("");
  const [liveListings,setLiveListings] = useState<Array<{id:string;name:string}>>([]);
  const [campaignStatusFilter,setCampaignStatusFilter] = useState("all");
  const [paymentBusyId,setPaymentBusyId] = useState<string|null>(null);
  const [aiMode,setAiMode] = useState<"create"|"conversion">("create");
  const [aiBusy,setAiBusy] = useState(false);
  const [aiBrief,setAiBrief] = useState("");
  const [aiResult,setAiResult] = useState<{headline:string;creativeText:string;callToAction:string;imagePrompt:string;videoScript:string;conversionTips:string[];uploadChecklist:string[];disclaimer:string}|null>(null);
  const [aiError,setAiError] = useState("");
  const [aiCopyWarning,setAiCopyWarning] = useState("");
  const [assistMode,setAssistMode] = useState<"manual"|"assist">("manual");
  const [aiDraftApplied,setAiDraftApplied] = useState(false);
  const [fitBusy,setFitBusy] = useState(false);
  const [fitNote,setFitNote] = useState("");

  /** Shorten the top announcement text so it fits the bar. The text stays editable. */
  async function fitAnnouncement() {
    const text = campaign.creativeText.trim();
    if (!text) { setFitNote("Enter the announcement text first."); return; }
    setFitBusy(true); setFitNote("");
    try {
      const response = await fetch("/api/advertising/announcement-fit", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ text }) });
      const payload = await response.json().catch(() => ({}));
      if (!response.ok || typeof payload.text !== "string") throw new Error(payload.error || "Kejetia AI Assist could not fit this text. Shorten it yourself.");
      setCampaign(current => ({ ...current, creativeText: payload.text }));
      if (payload.source === "assistant") setAiDraftApplied(true);
      setFitNote(payload.source === "assistant" ? "Kejetia AI Assist rewrote your text to fit. Check it still says what you mean." : payload.source === "shortened" ? "Kejetia AI Assist was not available, so the text was cut at a whole word to fit. Check it and edit if needed." : "Your text already fits the announcement bar.");
    } catch (failure) {
      setFitNote(failure instanceof Error ? failure.message : "Kejetia AI Assist could not fit this text. Shorten it yourself.");
    } finally { setFitBusy(false); }
  }


  const load = useCallback(async () => {
    try {
      const [me,apps,camps] = await Promise.all([
        fetch("/api/auth/me",{cache:"no-store"}),
        fetch("/api/advertising/applications",{cache:"no-store"}),
        fetch("/api/advertising/campaigns",{cache:"no-store"})
      ]);
      if (!me.ok) { router.replace("/account?returnTo=%2Fadvertise"); return; }
      const mePayload = await me.json();
      if (mePayload?.authenticated !== true || !mePayload.user) {
        router.replace("/account?returnTo=%2Fadvertise");
        return;
      }
      setUser(mePayload.user);
      if (apps.ok) { const payload=await apps.json(); const items:Application[]=payload.items||[]; setApplications(items); const current=items.find(app=>app.status==="pending"||app.status==="approved"); if(current){setForm({businessName:current.businessName||"",contactName:current.contactName||"",email:current.email||"",phone:current.phone||"",country:current.country||"Ghana",category:current.category||"Retail / Consumer brand",website:current.website||"",registrationNumber:current.registrationNumber||"",objective:current.objective||"Reach and brand awareness"});} }
      if (camps.ok) { const payload=await camps.json(); setCampaigns(payload.items||[]); }
    } catch { setError("Unable to connect. Please try again."); }
  }, [router]);
  useEffect(()=>{void load()},[load]);
  const isApprovedVendor = user?.role === "seller" && user?.sellerStatus === "approved";
  useEffect(() => {
    // The Message action needs one of the vendor's own live listings.
    if (!isApprovedVendor) return;
    let cancelled = false;
    fetch("/api/seller/products", { cache: "no-store" })
      .then(response => response.ok ? response.json() : { items: [] })
      .then(payload => { if (!cancelled) setLiveListings((Array.isArray(payload?.items) ? payload.items : []).filter((item: { status?: string }) => item?.status === "active").map((item: { _id?: unknown; name?: unknown }) => ({ id: String(item._id || ""), name: String(item.name || "Listing") })).filter((item: { id: string }) => /^[a-f\d]{24}$/i.test(item.id))); })
      .catch(() => { if (!cancelled) setLiveListings([]); });
    return () => { cancelled = true; };
  }, [isApprovedVendor]);
  const quotedPrice = quoteAdCampaign(campaign.placement, campaign.startAt, campaign.endAt);

  async function startCampaignPayment(campaignId: string) {
    setPaymentBusyId(campaignId); setError(""); setMessage("");
    try {
      const response = await fetch("/api/advertising/payments/initialize", {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ campaignId, provider: "paystack" })
      });
      const payload = await response.json().catch(() => ({}));
      if (!response.ok || !payload.checkoutUrl) throw new Error(payload.error || "Unable to start secure campaign checkout.");
      window.location.assign(payload.checkoutUrl);
    } catch (paymentError) {
      setError(paymentError instanceof Error ? paymentError.message : "Unable to start secure campaign checkout.");
      setPaymentBusyId(null);
    }
  }

  async function runPromotionsAssistant() {
    setAiBusy(true); setAiError(""); setError("");
    try {
      const response = await fetch("/api/advertising/ai-assistant", {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ mode: aiMode, brief: aiBrief, businessName: form.businessName, productOrOffer: campaign.name, placement: campaign.placement, objective: campaign.objective, currentCopy: campaign.creativeText, destinationUrl: adCtaHref(campaign), budget: quotedPrice ? String(quotedPrice.amount) : "", startAt: campaign.startAt, endAt: campaign.endAt })
      });
      const payload = await response.json().catch(() => ({}));
      if (!response.ok || !payload.result) throw new Error(payload.error || "Kejetia AI Assist could not prepare suggestions.");
      setAiResult(payload.result);
      setAiCopyWarning(payload.result?.creativeText?.length > 180
        ? `AI suggested copy is ${payload.result.creativeText.length} characters; the homepage carousel allows 180. Shorten it before applying.`
        : "");
      setMessage(aiMode === "create" ? "Kejetia AI Assist prepared a draft. Review it before applying or submitting." : "Kejetia AI Assist prepared suggestions from the details you supplied.");
    } catch (failure) {
      setAiError(failure instanceof Error ? failure.message : "Kejetia AI Assist is temporarily unavailable.");
    } finally { setAiBusy(false); }
  }

  function applyAiDraft() {
    if (!aiResult) return;
    const maxCreativeTextLength = 180;
    if (aiResult.creativeText.length > maxCreativeTextLength) {
      setAiCopyWarning(`This AI copy is ${aiResult.creativeText.length} characters, but the carousel allows ${maxCreativeTextLength}. Shorten it before applying so the ending is not cut off.`);
      return;
    }
    setCampaign(current => ({ ...current, name: current.name.trim() || aiResult.headline, creativeText: aiResult.creativeText }));
    setAiDraftApplied(true);
    setMessage("Kejetia AI Assist copy applied to your editable draft. Review all details before submitting.");
    setAiError("");
    setAiCopyWarning("");
  }

  async function submitApplicationAndCampaign(e:FormEvent) {
    e.preventDefault();
    if (!canUseAdvertiserPortal) { setError("The advertiser portal is available to buyer and vendor accounts only. Staff and Super Admin must use their assigned administrative tools."); return; }
    setBusy(true);setMessage("");setError("");
    try {
      if (!form.businessName.trim() || !form.contactName.trim() || !form.country.trim() || !form.category.trim() || (!form.email.trim() && !form.phone.trim())) {
        setError("Complete the business details and provide an email address or phone number.");
        return;
      }
      const currentApplication = applications.find(app=>app.status==="pending"||app.status==="approved");
      if (currentApplication?.status === "pending") {
        const applicationResponse = await fetch("/api/advertising/applications", {
          method:"PATCH",
          headers:{"Content-Type":"application/json"},
          body:JSON.stringify(form)
        });
        const applicationPayload = await applicationResponse.json().catch(()=>({}));
        if (!applicationResponse.ok) {
          setError(applicationPayload.error || "Your business details could not be updated. Please check the details and try again.");
          await load();
          return;
        }
      } else if (!currentApplication) {
        const applicationResponse = await fetch("/api/advertising/applications", {
          method:"POST",
          headers:{"Content-Type":"application/json"},
          body:JSON.stringify(form)
        });
        const applicationPayload = await applicationResponse.json().catch(()=>({}));
        if (!applicationResponse.ok) {
          setError(applicationPayload.error || "Your Business Account or campaign could not be saved. Please check the details and try again.");
          await load();
          return;
        }
      }
      if (!campaign.name.trim() || !campaign.startAt || !campaign.endAt) { setError("Enter a campaign name, start date and end date.");return; }
      const hasR2Creative = campaign.creativeUrl.startsWith("https://");
      const unchangedLegacyCreative = Boolean(editingCampaignId && campaign.creativeUrl.startsWith("data:image/"));
      if (campaign.placement === "top_strip" ? !campaign.creativeText.trim() : !(hasR2Creative || unchangedLegacyCreative)) { setError(campaign.placement === "top_strip" ? "Enter the text to display in the homepage carousel." : "Upload a campaign image before submitting."); return; }
      if (new Date(campaign.endAt) <= new Date(campaign.startAt)) { setError("The campaign end date must be after its start date.");return; }
      const ctaCheck = normalizeAdCta(campaign);
      if (!ctaCheck.ok) { setError(ctaCheck.error); return; }
      const campaignResponse = await fetch(editingCampaignId ? `/api/advertising/campaigns/${editingCampaignId}` : "/api/advertising/campaigns",{method:editingCampaignId?"PATCH":"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({...campaign,aiAssisted:aiDraftApplied,destinationUrl:campaign.ctaType==="website"?campaign.ctaTarget:"",creativeUrl:campaign.placement === "top_strip" ? "" : campaign.creativeUrl})});
      const campaignPayload = await campaignResponse.json().catch(()=>({}));
      if (!campaignResponse.ok) {
        setError(campaignPayload.error||"Your campaign could not be submitted. Please review the details and try again.");
        await load();return;
      }
      setMessage(editingCampaignId ? "Your campaign changes have been saved and returned for review." : "Your campaign application has been submitted successfully and is now under review. Please allow our team time to review it. We will contact you with an update.");
      setEditingCampaignId(null);
      setAiDraftApplied(false);
      setCampaign({name:"",packageId:"homepage_banner",placement:"top_strip",templateId:"hero-sale",objective:"Reach and brand awareness",creativeUrl:"",creativeText:"",textAnimation:"none",destinationUrl:"",ctaType:"whatsapp" as AdCtaType,ctaTarget:"",startAt:"",endAt:"",budget:""});
      await load();
    } catch { setError("Unable to connect. Please try again."); }
    finally { setBusy(false); }
  }

  const approved=applications.some(app=>app.status==="approved");
  const existingApplication=applications.some(app=>app.status==="pending"||app.status==="approved");
  const canUseAdvertiserPortal=Boolean(user && (user.role === "buyer" || user.role === "seller") && !(user.role === "seller" && user.sellerStatus === "suspended"));
  const canPlanCampaign=canUseAdvertiserPortal && (approved || existingApplication || Boolean(form.businessName.trim()));
  const filteredCampaigns=campaigns.filter(item => (campaignStatusFilter === "all" || item.status === campaignStatusFilter) && `${item.name} ${item.placement} ${item.objective}`.toLowerCase().includes(campaignSearch.toLowerCase()));
  const campaignCounts={all:campaigns.length,pending_review:campaigns.filter(item=>item.status==="pending_review").length,active:campaigns.filter(item=>item.status==="active").length,ended:campaigns.filter(item=>item.status==="ended").length};

  return <main className="app-page"><div className="app-shell">
    <Link href="/" className="back-link"><ArrowLeft size={16}/> Kejetia Market Online Shopping Mall</Link>
    <div className="page-title"><div><span className="section-kicker">KEJETIA MARKET ONLINE SHOPPING MALL · BUSINESS</span><h1>Put your brand in the market.</h1><p>Manage advertising from your existing Kejetia Market login. Business Account creation is automatic; each campaign and final price must be approved before payment opens.</p></div><span className="account-role"><Megaphone size={15}/> Advertiser portal</span></div>
    <section className="dashboard-card" style={{marginBottom:22}}>
      <div className="advertise-hero-grid"><div><span className="section-kicker">GROW WITH KEJETIA MARKET ONLINE SHOPPING MALL</span><h2>More discovery.<br/>More opportunity.</h2><p>Create or update your Business Account without waiting for admin approval. Submit each advertisement for review; secure payment becomes available only after the campaign and final price are approved. Paid campaigns launch or schedule according to approved dates, and later moderation can pause policy-breaking content.</p><div className="advertise-points"><span><ShieldCheck size={17}/> Verified businesses</span><span><BarChart3 size={17}/> Campaign reporting</span><span><Sparkles size={17}/> Festival sponsorships</span></div></div><div className="advertise-mini-cards"><div><Building2/><b>Business advertising</b><small>Business and brand campaigns</small></div><div><CalendarDays/><b>Kejetia Big Market Festival</b><small>Signature event sponsorship</small></div><div><CheckCircle2/><b>Reviewed placements</b><small>Clear approval and status</small></div></div></div>
    </section>

    {error&&<div className="form-message form-error" role="alert">{error}</div>}{message&&<div className="form-message" role="status">{message}</div>}
    {!user&&<div className="form-message">Please <Link href="/account" className="text-link">sign in</Link> with your existing Customer or Vendor Account before creating a Business Account or submitting an advertisement.</div>}
    {user && !canUseAdvertiserPortal && <div className="form-message form-error" role="alert">This portal is available to Customer and eligible Vendor Accounts. Staff and Super Admin accounts must use their assigned review and administration tools. Suspended Vendor Accounts must contact support for review.</div>}

    <section className="dashboard-card" style={{marginBottom:22}}>
      <div className="card-heading"><Target/><div><h2>Choose the right advertising placement</h2><p>Plan for your audience and campaign objective. Final availability and price are confirmed during review.</p></div></div>
      <div className="advertise-mini-cards">
        {[
          {icon:<Eye size={20}/>,name:"Homepage text carousel",detail:"Text-only message in the top carousel",placement:"top_strip"},
          {icon:<Search size={20}/>,name:"Sponsored search",detail:"Reach shoppers exploring relevant terms",placement:"sponsored_search"},
          {icon:<Building2 size={20}/>,name:"Category feature",detail:"Showcase a brand in a relevant category",placement:"category_feature"},
          {icon:<CalendarDays size={20}/>,name:"Festival takeover",detail:"Time-bound seasonal brand campaign",placement:"festival_takeover"},
          {icon:<WalletCards size={20}/>,name:"Deals and coupons",detail:"Promote an offer with a clear call to action",placement:"deals_coupon"},
          {icon:<BarChart3 size={20}/>,name:"Wholesale spotlight",detail:"Reach business and bulk-buying customers",placement:"wholesale_spotlight"}
        ].map(item=><button type="button" key={item.placement} className="dashboard-card" style={{textAlign:"left",cursor:"pointer",minWidth:0}} onClick={()=>setCampaign({...campaign,placement:item.placement})}><span style={{display:"inline-flex",marginBottom:8}}>{item.icon}</span><b style={{display:"block"}}>{item.name}</b><small>{item.detail}</small><small style={{display:"block",marginTop:8,color:"var(--color-primary,#F36F21)"}}>Select placement</small></button>)}
      </div>
      <div className="advertise-points"><span><ShieldCheck size={16}/> Creative and destination reviewed</span><span><Clock3 size={16}/> Schedule and status tracking</span><span><BarChart3 size={16}/> Reporting only when measured data exists</span></div>
    </section>

    <section className="dashboard-card" style={{marginBottom:22,border:"1px solid #F36F21"}}>
      <div className="card-heading"><Sparkles color="#F36F21"/><div><h2>How do you want to write your promotion?</h2><p>Write it yourself, or let Kejetia AI Assist draft the words for you to check. Kejetia AI Assist never publishes or pays for a promotion.</p></div></div>
      <div className="kj-mode-toggle" role="group" aria-label="Choose how to write your promotion" style={{marginBottom:14}}>
        <button type="button" aria-pressed={assistMode==="manual"} onClick={()=>setAssistMode("manual")}>Manual</button>
        <button type="button" aria-pressed={assistMode==="assist"} onClick={()=>setAssistMode("assist")}>Kejetia AI Assist</button>
      </div>
      {assistMode==="manual" && <p className="muted-copy" style={{margin:0}}>You are writing this promotion yourself in the planner below.</p>}
      {assistMode==="assist" && <>
      <div className="form-grid">
        <label className="field-label">What do you need?
          <select value={aiMode} onChange={e=>{setAiMode(e.target.value as "create"|"conversion");setAiResult(null);setAiError("");setAiCopyWarning("");}}>
            <option value="create">Create a campaign draft</option><option value="conversion">Improve conversion potential</option>
          </select>
        </label>
        <label className="field-label">Product, offer, audience or campaign brief
          <input value={aiBrief} onChange={e=>setAiBrief(e.target.value)} maxLength={1200} placeholder="e.g. Affordable school bags for families in Kumasi"/>
        </label>
      </div>
      <div className="advertise-points"><span><Sparkles size={16}/> Headlines and calls to action</span><span><Eye size={16}/> Image and video creative briefs</span><span><BarChart3 size={16}/> Practical conversion tips</span></div>
      <button type="button" className="button button-primary" onClick={()=>void runPromotionsAssistant()} disabled={aiBusy||!user||!canUseAdvertiserPortal}>
        <Sparkles size={16}/>{aiBusy?"Preparing suggestions…":aiMode==="create"?"Generate campaign ideas":"Analyze conversion opportunities"}
      </button>
      {!user&&<small>Sign in to use Kejetia AI Assist.</small>}
      {aiError&&<div className="form-message form-error" role="alert">{aiError}</div>}
      {aiResult&&aiMode==="create"&&aiResult.creativeText.length>180&&<div className="form-message" role="status">Suggested copy: {aiResult.creativeText.length}/180 characters. Shorten it to fit the homepage carousel, or copy the full brief and edit it before applying.</div>}
      {aiCopyWarning&&<div className="form-message form-error" role="alert">{aiCopyWarning}</div>}
      {aiResult&&<div className="dashboard-card" style={{marginTop:16,padding:16}}>
        <h3>{aiResult.headline}</h3><p><b>Suggested copy</b></p><p style={{whiteSpace:"pre-wrap"}}>{aiResult.creativeText}</p>
        <p><b>Call to action</b>: {aiResult.callToAction}</p><p><b>Image / banner creation brief</b></p><p>{aiResult.imagePrompt}</p>
        <p><b>Short video script</b></p><p style={{whiteSpace:"pre-wrap"}}>{aiResult.videoScript}</p>
        <p><b>Conversion improvement ideas</b></p><ul>{aiResult.conversionTips.map((tip,index)=><li key={index}>{tip}</li>)}</ul>
        <p><b>Before upload</b></p><ul>{aiResult.uploadChecklist.map((tip,index)=><li key={index}>{tip}</li>)}</ul>
        <small>{aiResult.disclaimer}</small>
        <div style={{display:"flex",gap:10,flexWrap:"wrap",marginTop:14}}>
          <button type="button" className="button button-primary" onClick={applyAiDraft} disabled={aiMode!=="create"}>Apply copy to campaign draft</button>
          <button type="button" className="button button-soft" onClick={()=>void navigator.clipboard?.writeText([aiResult.headline,aiResult.creativeText,"CTA: "+aiResult.callToAction,"Creative brief: "+aiResult.imagePrompt,"Video script: "+aiResult.videoScript].join("\n\n"))}>Copy creative brief</button>
        </div>
      </div>}
      </>}
    </section>

    <div className="seller-dashboard">
      <section className="dashboard-card campaign-planner-card"><div className="card-heading"><Megaphone/><div><h2>Campaign planner</h2><p>Choose a package, select where your creative should appear, set dates and submit for review. Payment becomes available only after approval and confirmation of the final price.</p></div></div>
      {!approved&&<div className="form-message">Your Business Account is created without admin approval. Each campaign must be approved before payment is enabled. Once payment is verified, the campaign launches or is scheduled for its selected start time. Campaigns can still be paused if a later safety or policy check finds a violation.</div>}
      <form className="form-stack campaign-planner-form" onSubmit={submitApplicationAndCampaign}>
        <div className="dashboard-card" style={{padding:16,marginBottom:8}}>
          <p className="muted-copy">{applications.some(app=>app.status==="pending")?"This is an older Business Account awaiting migration. You can update the profile; new Business Accounts are created automatically.":applications.some(app=>app.status==="approved")?"Your Business Account is ready. Confirm the details below and submit or edit campaigns as needed.":"Complete these details to create your Business Account. Campaigns are reviewed separately."}</p>
          <div className="card-heading"><Building2/><div><h3 style={{margin:0}}>Business details</h3><p>Complete these details once to create or update your linked Business Account. Campaigns are reviewed separately.</p></div></div>
          <input placeholder="Business or brand name" value={form.businessName} onChange={e=>setForm({...form,businessName:e.target.value})} required maxLength={160} disabled={busy}/>
          <input placeholder="Contact person's full name" value={form.contactName} onChange={e=>setForm({...form,contactName:e.target.value})} required maxLength={120} disabled={busy}/>
          <div className="form-grid">
            <input type="email" placeholder="Business email address" value={form.email} onChange={e=>setForm({...form,email:e.target.value})} maxLength={254} disabled={busy}/>
            <input type="tel" placeholder="Business phone number (email or phone required)" value={form.phone} onChange={e=>setForm({...form,phone:e.target.value})} maxLength={40} disabled={busy}/>
          </div>
          <div className="form-grid">
            <label className="field-label">Country<select value={form.country} onChange={e=>setForm({...form,country:e.target.value})} required disabled={busy}>{["Ghana","Nigeria","Kenya","South Africa","Uganda","United States","United Kingdom","Other"].map(country=><option key={country} value={country}>{country}</option>)}</select></label>
            <label className="field-label">Business category<select value={form.category} onChange={e=>setForm({...form,category:e.target.value})} required disabled={busy}>{["Retail / Consumer brand","Food and beverages","Fashion and beauty","Technology","Financial services","Wholesale / Distribution","Travel and hospitality","Education","Health and wellness","Other"].map(category=><option key={category} value={category}>{category}</option>)}</select></label>
          </div>
          <input type="url" placeholder="Business website (optional, include https://)" value={form.website} onChange={e=>setForm({...form,website:e.target.value})} maxLength={500} disabled={busy}/>
          <input placeholder="Business registration number (optional)" value={form.registrationNumber} onChange={e=>setForm({...form,registrationNumber:e.target.value})} maxLength={120} disabled={busy}/>
        </div>
        <input placeholder="Campaign name" value={campaign.name} onChange={e=>setCampaign({...campaign,name:e.target.value})} required maxLength={120} disabled={!canPlanCampaign}/>
        <label className="field-label">Advertising package<select value={campaign.packageId} onChange={e=>{const selected=campaignPackages.find(pkg=>pkg.id===e.target.value)||campaignPackages[0];setCampaign({...campaign,packageId:selected.id,placement:selected.placement});}} disabled={!canPlanCampaign}>{campaignPackages.map(pkg=><option value={pkg.id} key={pkg.id}>{pkg.name} · from {money(AD_PLACEMENT_RATES[pkg.placement].weekly)} a week</option>)}</select><small className="muted-copy">{campaignPackages.find(pkg=>pkg.id===campaign.packageId)?.description||"Select a package to see its placement details."}</small></label>
        <label className="field-label">Where would you like your advertisement to appear?<select value={campaign.placement} onChange={e=>setCampaign({...campaign,placement:e.target.value})} disabled={!canPlanCampaign}>{Object.entries(placementNames).map(([value,label])=><option value={value} key={value}>{label}</option>)}</select><small className="muted-copy">The price below updates for the placement and dates you select. Kejetia Market approves every promotion before payment opens.</small></label>
        <div className="dashboard-card" style={{padding:16}}>
          <div className="card-heading"><WalletCards/><div><h3 style={{margin:0}}>Price for this promotion</h3><p>Fixed prices: no bidding and no hidden fees.</p></div></div>
          {AD_PLACEMENT_RATES[campaign.placement] ? <>
            <strong style={{display:"block",fontSize:24}}>{quotedPrice ? money(quotedPrice.amount) : money(AD_PLACEMENT_RATES[campaign.placement].weekly)}</strong>
            <span className="muted-copy">{quotedPrice ? `For the ${quotedPrice.days} day${quotedPrice.days===1?"":"s"} you selected.` : "For up to 7 days. Choose your dates to see your exact price."}</span>
            <p className="muted-copy">{money(AD_PLACEMENT_RATES[campaign.placement].weekly)} for up to 7 days · {money(AD_PLACEMENT_RATES[campaign.placement].monthly)} for 30 days. You pay only after Kejetia Market approves the promotion.</p>
          </> : <p className="muted-copy">Kejetia Market will confirm the price for this placement during review, before any payment.</p>}
        </div>
        <div className="form-grid">
          <label className="field-label">What should shoppers do?<select value={campaign.ctaType} onChange={e=>setCampaign({...campaign,ctaType:e.target.value as AdCtaType,ctaTarget:""})} disabled={!canPlanCampaign || busy}>{ctaChoices.map(choice=><option value={choice.value} key={choice.value} disabled={choice.value==="message"&&liveListings.length===0}>{choice.label}{choice.value==="message"&&liveListings.length===0?" (needs a live listing)":""}</option>)}</select><small className="muted-copy">{ctaChoices.find(choice=>choice.value===campaign.ctaType)?.help}</small></label>
          {campaign.ctaType === "message"
            ? <label className="field-label">Listing shoppers message you about<select value={campaign.ctaTarget} onChange={e=>setCampaign({...campaign,ctaTarget:e.target.value})} required disabled={!canPlanCampaign || busy}><option value="">Choose a live listing</option>{liveListings.map(item=><option value={item.id} key={item.id}>{item.name}</option>)}</select></label>
            : campaign.ctaType === "website"
              ? <label className="field-label">Website link (optional)<input type="url" placeholder="https://your-website.com/product-or-offer" value={campaign.ctaTarget} onChange={e=>setCampaign({...campaign,ctaTarget:e.target.value})} maxLength={1000} disabled={!canPlanCampaign || busy}/><small className="muted-copy">Reviewed with your promotion.</small></label>
              : <label className="field-label">{campaign.ctaType === "call" ? "Phone number to call" : "WhatsApp number"}<input type="tel" inputMode="tel" autoComplete="tel" placeholder="0241234567" value={campaign.ctaTarget} onChange={e=>setCampaign({...campaign,ctaTarget:e.target.value})} maxLength={20} required disabled={!canPlanCampaign || busy}/><small className="muted-copy">A Ghana number. It is shown to shoppers only as the button on your promotion.</small></label>}
        </div>
        <label className="field-label">Campaign objective<select value={campaign.objective} onChange={e=>setCampaign({...campaign,objective:e.target.value})} disabled={!canPlanCampaign}><option>Reach and brand awareness</option><option>Product discovery</option><option>Website traffic</option><option>Sales and promotions</option><option>Festival sponsorship</option><option>Wholesale enquiries</option></select></label>
        <div className="form-grid"><label className="field-label">Start date and time<input type="datetime-local" value={campaign.startAt} onChange={e=>setCampaign({...campaign,startAt:e.target.value})} required disabled={!canPlanCampaign}/></label><label className="field-label">End date and time<input type="datetime-local" value={campaign.endAt} onChange={e=>setCampaign({...campaign,endAt:e.target.value})} required disabled={!canPlanCampaign}/></label></div>
        <div className="form-grid"><label className="field-label">{campaign.placement === "top_strip" ? "Carousel text (required)" : "Campaign image (required)"}{campaign.placement === "top_strip" ? <textarea placeholder="Enter the short message shoppers will see in the top carousel" value={campaign.creativeText} onChange={e=>setCampaign({...campaign,creativeText:e.target.value})} maxLength={180} required disabled={!canPlanCampaign || busy}/> : <AdvertisingTemplateStudio businessName={form.businessName} templateId={campaign.templateId} onTemplateChange={templateId => setCampaign(current => ({ ...current, templateId }))} disabled={!canPlanCampaign || busy} onCreativeReady={(url, templateId) => { setCampaign(current => ({ ...current, creativeUrl: url, templateId })); setMessage(url ? "Banner preview accepted and saved to your campaign draft." : ""); }} />}</label></div>
        {campaign.placement === "top_strip" && <div className="dashboard-card" style={{padding:16}}>
          <p className="muted-copy" style={{marginTop:0}}>{campaign.creativeText.trim().length} characters. Text of {ANNOUNCEMENT_FIT_CHARS} characters or fewer reads best as it moves across the top bar.</p>
          <div style={{display:"flex",gap:10,flexWrap:"wrap",alignItems:"center"}}>
            <button type="button" className="button button-soft" onClick={()=>void fitAnnouncement()} disabled={fitBusy || busy || !canPlanCampaign}><Sparkles size={16}/>{fitBusy ? "Fitting your text…" : "Fit my text with Kejetia AI Assist"}</button>
            <label className="field-label" style={{margin:0}}>Animated text<select value={campaign.textAnimation} onChange={e=>setCampaign({...campaign,textAnimation:normalizeTextAnimation(e.target.value)})} disabled={!canPlanCampaign || busy}><option value="none">No animation</option><option value="pulse">Pulse</option><option value="wave">Wave</option><option value="highlight">Highlight</option></select></label>
          </div>
          {fitNote && <p className="muted-copy" role="status" style={{marginBottom:0}}>{fitNote}</p>}
        </div>}
        <div className="dashboard-card" style={{padding:16}}>
          <div className="card-heading"><Eye/><div><h3 style={{margin:0}}>Campaign setup preview</h3><p>Preview the content shoppers will see in the selected placement.</p></div></div>
          {campaign.placement === "top_strip" && <div className="advertise-creative-preview">{campaign.creativeText.trim() ? <p className="kj-text-anim-preview"><AnimatedAnnouncementText text={campaign.creativeText.trim()} animation={campaign.textAnimation} /></p> : <p>Your top announcement text preview will appear here.</p>}</div>}
          {campaign.placement !== "top_strip" && (campaign.creativeUrl.startsWith("https://") || campaign.creativeUrl.startsWith("data:image/")) && <div className="advertise-creative-preview"><Image src={campaign.creativeUrl} alt="Campaign image preview" loading="lazy" width={800} height={450} unoptimized style={{ width: "100%", height: "auto", objectFit: "contain" }} /></div>}
          {campaign.placement !== "top_strip" && campaign.creativeUrl && <button type="button" className="button" onClick={()=>setCampaign({...campaign,creativeUrl:""})} disabled={busy}>Remove selected image</button>}
          <p className="muted-copy" style={{marginBottom:0}}>Button shoppers will see: <b>{adCtaLabel(campaign.ctaType)}</b>{adCtaHref(campaign) ? "" : campaign.ctaType === "website" ? " — no link added, so the promotion will not open anything." : " — add the details above."}</p>
          </div>
        <div className="form-grid"><button className="button button-primary campaign-submit-button" disabled={busy||!canPlanCampaign}>{busy?(editingCampaignId?"Saving changes…":"Submitting for review…"):(editingCampaignId?"Save campaign changes":"Submit campaign for review")}</button>{editingCampaignId&&<button type="button" className="button" disabled={busy} onClick={()=>{setEditingCampaignId(null);setCampaign({name:"",packageId:"homepage_banner",placement:"top_strip",templateId:"hero-sale",objective:"Reach and brand awareness",creativeUrl:"",creativeText:"",textAnimation:"none",destinationUrl:"",ctaType:"whatsapp" as AdCtaType,ctaTarget:"",startAt:"",endAt:"",budget:""});setError("");setMessage("Campaign editing cancelled.");}}>Cancel editing</button>}</div>
        <small className="muted-copy">Policy summary: campaigns must use lawful, accurate creative and assets you are authorised to use; sponsored content must be clearly labelled; prohibited, misleading or unsafe ads may be rejected or removed. Submission does not reserve inventory or purchase placement. Verified payment and automated eligibility checks trigger immediate launch or scheduling; campaigns may be paused or removed if subsequent policy checks identify a violation. Any final price, discount, payment processing fee and applicable tax will be shown before payment.</small>
      </form>
    </section>
    </div>

    {existingApplication && <section className="dashboard-card inventory-card"><div className="card-heading"><BarChart3/><div><h2>Campaign management</h2><p>Track real submissions, approval status and billing readiness. Performance metrics appear only when reliable measurement is available.</p></div></div>
      <div className="advertise-mini-cards">
        {[{label:"All campaigns",value:campaignCounts.all,status:"all"},{label:"Awaiting review",value:campaignCounts.pending_review,status:"pending_review"},{label:"Active",value:campaignCounts.active,status:"active"},{label:"Ended",value:campaignCounts.ended,status:"ended"}].map(item=><button type="button" key={item.status} onClick={()=>setCampaignStatusFilter(item.status)} className="dashboard-card" style={{textAlign:"left",cursor:"pointer",border:campaignStatusFilter===item.status?"2px solid var(--color-primary,#F36F21)":undefined}}><small>{item.label}</small><strong style={{display:"block",fontSize:24}}>{item.value}</strong></button>)}
      </div>
      <div className="form-grid" style={{margin:"16px 0"}}>
        <label className="field-label">Search campaigns<input value={campaignSearch} onChange={e=>setCampaignSearch(e.target.value)} placeholder="Search by name, placement or objective"/></label>
        <label className="field-label">Filter status<select value={campaignStatusFilter} onChange={e=>setCampaignStatusFilter(e.target.value)}><option value="all">All statuses</option><option value="pending_review">Pending review</option><option value="approved">Approved</option><option value="active">Active</option><option value="scheduled">Scheduled</option><option value="paused">Paused</option><option value="ended">Ended</option><option value="rejected">Rejected</option></select></label>
      </div>
      {campaigns.length===0?<div className="loading-card">No campaigns submitted yet.</div>:filteredCampaigns.length===0?<div className="loading-card">No campaigns match this search or status filter.</div>:<div className="advertise-status-list">{filteredCampaigns.map(c=><div className="advertise-status-row" key={c._id}><span><b>{c.name}</b><small>{placementNames[c.placement]||c.placement} · {new Date(c.startAt).toLocaleString()}</small></span><span className={`status-pill status-${c.status}`}>{c.status.replaceAll("_"," ")}</span><span>{money(c.budget)}</span><small>Action: {adCtaLabel(c.ctaType || "website")}</small><small>Billing: {c.billingStatus}</small>{c.performance && <small>Performance: {c.performance.impressions} impressions · {c.performance.clicks} valid clicks · {c.performance.ctr}% CTR <span title="Counts represent consented unique visitors per UTC day.">ⓘ</span></small>}{c.reviewNote&&<small>{c.reviewNote}</small>}{c.status==="approved"&&c.billingStatus==="payment_pending"&&<small>Paid but still showing unpaid? Report it to support with your payment reference and receipt. Kejetia Market can confirm the payment after reviewing your evidence — do not pay twice.</small>}{c.status==="approved"&&c.billingStatus!=="paid"&&c.billingStatus!=="admin_comped"&&<div style={{display:"flex",gap:8,flexWrap:"wrap"}}><button type="button" className="button button-primary" disabled={paymentBusyId===c._id} onClick={()=>void startCampaignPayment(c._id)}>{paymentBusyId===c._id?"Opening checkout…":"Pay with Paystack"}</button></div>}{c.billingStatus==="paid"&&<small>Payment confirmed. Campaign status: {c.status.replaceAll("_"," ")}.</small>}{(["pending_review","rejected"].includes(c.status))&&!c.boostProductId&&<button type="button" className="button" disabled={busy} onClick={()=>{setEditingCampaignId(c._id);setCampaign({name:c.name,packageId:campaignPackages.find(pkg=>pkg.placement===c.placement)?.id||"homepage_banner",placement:c.placement,templateId:c.templateId || "hero-sale",objective:c.objective,creativeUrl:c.creativeUrl||"",creativeText:c.creativeText||"",textAnimation:normalizeTextAnimation(c.textAnimation),destinationUrl:c.destinationUrl||"",ctaType:c.ctaType||"website",ctaTarget:c.ctaTarget||c.destinationUrl||"",startAt:toLocalDateTimeInput(c.startAt),endAt:toLocalDateTimeInput(c.endAt),budget:c.budget==null?"":String(c.budget)});setError("");setMessage(`Editing “${c.name}”. Save your changes to resubmit it for review.`);window.scrollTo({top:0,behavior:"smooth"});}}>Edit campaign</button>}</div>)}</div>}
    </section>}
  </div></main>;
}
