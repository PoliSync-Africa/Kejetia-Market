"use client";

import { ChangeEvent, FormEvent, useCallback, useEffect, useState } from "react";
import Link from "next/link";
import Image from "next/image";
import { prepareImageFileForUpload } from "@/lib/image-client";
import AdvertisingTemplateStudio from "./AdvertisingTemplateStudio";
import { useRouter } from "next/navigation";
import { ArrowLeft, BarChart3, Building2, CalendarDays, CheckCircle2, Megaphone, ShieldCheck, Sparkles, Search, Eye, WalletCards, Target, Clock3 } from "lucide-react";

type Application = { _id: string; businessName: string; contactName?: string; email?: string; phone?: string; country: string; category: string; website?: string; registrationNumber?: string; objective?: string; status: string; createdAt: string; reviewNote?: string };
type Campaign = { _id: string; name: string; placement: string; templateId?: string; objective: string; status: string; billingStatus: string; startAt: string; endAt: string; budget?: number | null; creativeUrl?: string; creativeText?: string; destinationUrl?: string; reviewNote?: string };

const campaignPackages = [
  { id: "category_banner", name: "Category banner", price: 250, days: 7, placement: "category_feature", description: "Image-led banner at the top of a relevant category page." },
  { id: "homepage_banner", name: "Homepage text carousel", price: 285, days: 7, placement: "top_strip", description: "Text-only message in the homepage top carousel." },
  { id: "featured_campaign", name: "Business campaign", price: 1000, days: 7, placement: "homepage_spotlight", description: "A reviewed brand campaign with a selected homepage placement." },
  { id: "multi_placement", name: "Multi-placement campaign", price: 3000, days: 30, placement: "homepage_spotlight", description: "A coordinated campaign across multiple approved placements." },
  { id: "monthly_brand", name: "Monthly brand campaign", price: 1500, days: 30, placement: "brand_store", description: "A 30-day brand visibility campaign." }
];

const placementNames: Record<string,string> = {
  top_strip: "Top media carousel", homepage_spotlight: "Homepage Spotlight", sponsored_search: "Sponsored Search",
  sponsored_product: "Sponsored Product", category_feature: "Category Feature",
  brand_store: "Brand Store Spotlight", festival_takeover: "Festival Takeover",
  deals_coupon: "Deals & Coupons", wholesale_spotlight: "Wholesale Spotlight"
};
const money = (value?: number | null) => value == null ? "Not set" : new Intl.NumberFormat("en-GH",{style:"currency",currency:"GHS"}).format(value);
const toLocalDateTimeInput = (value: string) => { const date = new Date(value); if (Number.isNaN(date.getTime())) return ""; const local = new Date(date.getTime() - date.getTimezoneOffset() * 60000); return local.toISOString().slice(0,16); };
const placementRates: Record<string,{price:number;days:number;note?:string}> = {
  top_strip:{price:285,days:7},
  homepage_spotlight:{price:1000,days:7,note:"A multi-placement campaign may receive a separate quote."},
  sponsored_search:{price:50,days:7,note:"Product promotion starting rate."},
  sponsored_product:{price:50,days:7,note:"Product promotion starting rate."},
  category_feature:{price:250,days:7},
  brand_store:{price:1500,days:30},
  festival_takeover:{price:0,days:0,note:"Custom quote after placement and dates are reviewed."},
  deals_coupon:{price:0,days:0,note:"Custom quote after offer and placement are reviewed."},
  wholesale_spotlight:{price:0,days:0,note:"Custom quote after campaign scope is reviewed."}
};

export default function AdvertisePage() {
  const router = useRouter();
  const [form,setForm] = useState({businessName:"",contactName:"",email:"",phone:"",country:"Ghana",category:"Retail / Consumer brand",website:"",registrationNumber:"",objective:"Reach and brand awareness"});
  const [campaign,setCampaign] = useState({name:"",packageId:"homepage_banner",placement:"top_strip",templateId:"hero-sale",objective:"Reach and brand awareness",creativeUrl:"",creativeText:"",destinationUrl:"",startAt:"",endAt:"",budget:"285"});
  const [applications,setApplications] = useState<Application[]>([]);
  const [campaigns,setCampaigns] = useState<Campaign[]>([]);
  const [user,setUser] = useState<{firstName:string;role:string;sellerStatus?:string}|null>(null);
  const [busy,setBusy] = useState(false);
  const [uploadingCreative,setUploadingCreative] = useState(false);
  const [editingCampaignId,setEditingCampaignId] = useState<string|null>(null);
  const [message,setMessage] = useState("");
  const [error,setError] = useState("");
  const [campaignSearch,setCampaignSearch] = useState("");
  const [campaignStatusFilter,setCampaignStatusFilter] = useState("all");
  const [paymentBusyId,setPaymentBusyId] = useState<string|null>(null);
  const [aiMode,setAiMode] = useState<"create"|"conversion">("create");
  const [aiBusy,setAiBusy] = useState(false);
  const [aiBrief,setAiBrief] = useState("");
  const [aiResult,setAiResult] = useState<{headline:string;creativeText:string;callToAction:string;imagePrompt:string;videoScript:string;conversionTips:string[];uploadChecklist:string[];disclaimer:string}|null>(null);
  const [aiError,setAiError] = useState("");
  const [aiCopyWarning,setAiCopyWarning] = useState("");


  const load = useCallback(async () => {
    try {
      const [me,apps,camps] = await Promise.all([
        fetch("/api/auth/me",{cache:"no-store"}),
        fetch("/api/advertising/applications",{cache:"no-store"}),
        fetch("/api/advertising/campaigns",{cache:"no-store"})
      ]);
      if (!me.ok) { router.replace("/advertiser/signup"); return; }
      const mePayload = await me.json();
      if (mePayload?.authenticated !== true || !mePayload.user) {
        router.replace("/advertiser/signup");
        return;
      }
      setUser(mePayload.user);
      if (apps.ok) { const payload=await apps.json(); const items:Application[]=payload.items||[]; setApplications(items); const current=items.find(app=>app.status==="pending"||app.status==="approved"); if(current){setForm({businessName:current.businessName||"",contactName:current.contactName||"",email:current.email||"",phone:current.phone||"",country:current.country||"Ghana",category:current.category||"Retail / Consumer brand",website:current.website||"",registrationNumber:current.registrationNumber||"",objective:current.objective||"Reach and brand awareness"});} }
      if (camps.ok) { const payload=await camps.json(); setCampaigns(payload.items||[]); }
    } catch { setError("Unable to connect. Please try again."); }
  }, [router]);
  useEffect(()=>{void load()},[load]);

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

  async function handleCreativeImageChange(e: ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    if (file.size <= 0 || file.size > 15 * 1024 * 1024) {
      setError("Campaign image source must be 15 MB or smaller. It will be optimized automatically.");
      return;
    }
    if (file.type === "image/svg+xml") {
      setError("SVG/vector files are not accepted for campaign photos. Choose a raster photo instead.");
      return;
    }

    setUploadingCreative(true);
    setError("");
    setMessage("");
    try {
      async function upload(source: File) {
        const formData = new FormData();
        formData.append("file", source);
        const response = await fetch("/api/uploads", {
          method: "POST",
          headers: { "x-upload-purpose": "campaign" },
          body: formData
        });
        const payload = await response.json().catch(() => ({}));
        return { response, payload };
      }

      let result = await upload(file);
      if (!result.response.ok && result.response.status === 415) {
        try {
          result = await upload(await prepareImageFileForUpload(file, "campaign"));
        } catch {
          // The server still validates and converts the actual source bytes.
        }
      }
      if (!result.response.ok || typeof result.payload.url !== "string" || !result.payload.url.startsWith("https://")) {
        setError(result.payload.error || "Campaign image upload failed. Please choose another raster image.");
        return;
      }
      setCampaign(current => ({ ...current, creativeUrl: result.payload.url }));
      setMessage("Campaign image uploaded and optimized in secure object storage.");
    } catch {
      setError("Unable to upload this image. Check your connection and try again.");
    } finally {
      setUploadingCreative(false);
    }
  }

  async function runPromotionsAssistant() {
    setAiBusy(true); setAiError(""); setError("");
    try {
      const response = await fetch("/api/advertising/ai-assistant", {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ mode: aiMode, brief: aiBrief, businessName: form.businessName, productOrOffer: campaign.name, placement: campaign.placement, objective: campaign.objective, currentCopy: campaign.creativeText, destinationUrl: campaign.destinationUrl, budget: campaign.budget, startAt: campaign.startAt, endAt: campaign.endAt })
      });
      const payload = await response.json().catch(() => ({}));
      if (!response.ok || !payload.result) throw new Error(payload.error || "The Promotions Assistant could not prepare suggestions.");
      setAiResult(payload.result);
      setAiCopyWarning(payload.result?.creativeText?.length > 180
        ? `AI suggested copy is ${payload.result.creativeText.length} characters; the homepage carousel allows 180. Shorten it before applying.`
        : "");
      setMessage(aiMode === "create" ? "AI campaign draft prepared. Review it before applying or submitting." : "AI conversion suggestions prepared using the details you supplied.");
    } catch (failure) {
      setAiError(failure instanceof Error ? failure.message : "AI assistance is temporarily unavailable.");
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
    setMessage("AI copy applied to your editable campaign draft. Review all details before submitting.");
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
          setError(applicationPayload.error || "Your company and campaign application could not be submitted. Please check the details and try again.");
          await load();
          return;
        }
      }
      if (!campaign.name.trim() || !campaign.startAt || !campaign.endAt) { setError("Enter a campaign name, start date and end date.");return; }
      const hasR2Creative = campaign.creativeUrl.startsWith("https://");
      const unchangedLegacyCreative = Boolean(editingCampaignId && campaign.creativeUrl.startsWith("data:image/"));
      if (campaign.placement === "top_strip" ? !campaign.creativeText.trim() : !(hasR2Creative || unchangedLegacyCreative)) { setError(campaign.placement === "top_strip" ? "Enter the text to display in the homepage carousel." : "Upload a campaign image before submitting."); return; }
      if (new Date(campaign.endAt) <= new Date(campaign.startAt)) { setError("The campaign end date must be after its start date.");return; }
      const campaignResponse = await fetch(editingCampaignId ? `/api/advertising/campaigns/${editingCampaignId}` : "/api/advertising/campaigns",{method:editingCampaignId?"PATCH":"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({...campaign,creativeUrl:campaign.placement === "top_strip" ? "" : campaign.creativeUrl,budget:campaign.budget===""?null:Number(campaign.budget)})});
      const campaignPayload = await campaignResponse.json().catch(()=>({}));
      if (!campaignResponse.ok) {
        setError(campaignPayload.error||"Your campaign could not be submitted. Please review the details and try again.");
        await load();return;
      }
      setMessage(editingCampaignId ? "Your campaign changes have been saved and returned for review." : "Your campaign application has been submitted successfully and is now under review. Please allow our team time to review it. We will contact you with an update.");
      setEditingCampaignId(null);
      setCampaign({name:"",packageId:"homepage_banner",placement:"top_strip",templateId:"hero-sale",objective:"Reach and brand awareness",creativeUrl:"",creativeText:"",destinationUrl:"",startAt:"",endAt:"",budget:"285"});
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
    <div className="page-title"><div><span className="section-kicker">KEJETIA MARKET ONLINE SHOPPING MALL · BUSINESS</span><h1>Put your brand in the market.</h1><p>Reach shoppers with clear campaign status. Payment opens only after your company, campaign, and final price are approved.</p></div><span className="account-role"><Megaphone size={15}/> Advertiser portal</span></div>
    <section className="dashboard-card" style={{marginBottom:22}}>
      <div className="advertise-hero-grid"><div><span className="section-kicker">GROW WITH KEJETIA MARKET ONLINE SHOPPING MALL</span><h2>More discovery.<br/>More opportunity.</h2><p>Submit your business details and campaign creative for review. Once your company, campaign, and final price are approved, secure payment becomes available. Paid campaigns launch or schedule according to the approved dates. Ongoing moderation can pause policy-breaking content.</p><div className="advertise-points"><span><ShieldCheck size={17}/> Verified businesses</span><span><BarChart3 size={17}/> Campaign reporting</span><span><Sparkles size={17}/> Festival sponsorships</span></div></div><div className="advertise-mini-cards"><div><Building2/><b>Business advertising</b><small>Business and brand campaigns</small></div><div><CalendarDays/><b>Kejetia Big Market Festival</b><small>Signature event sponsorship</small></div><div><CheckCircle2/><b>Reviewed placements</b><small>Clear approval and status</small></div></div></div>
    </section>

    {error&&<div className="form-message form-error" role="alert">{error}</div>}{message&&<div className="form-message" role="status">{message}</div>}
    {!user&&<div className="form-message">Please <Link href="/account" className="text-link">sign in or create an account</Link> before submitting your campaign application.</div>}
    {user && !canUseAdvertiserPortal && <div className="form-message form-error" role="alert">This portal is for buyer and seller accounts. Staff and Super Admin accounts must use their assigned review and administration tools. Suspended seller accounts must contact support for review.</div>}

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
        ].map(item=><button type="button" key={item.placement} className="dashboard-card" style={{textAlign:"left",cursor:"pointer",minWidth:0}} onClick={()=>setCampaign({...campaign,placement:item.placement})}><span style={{display:"inline-flex",marginBottom:8}}>{item.icon}</span><b style={{display:"block"}}>{item.name}</b><small>{item.detail}</small><small style={{display:"block",marginTop:8,color:"var(--color-primary,#e87518)"}}>Select placement</small></button>)}
      </div>
      <div className="advertise-points"><span><ShieldCheck size={16}/> Creative and destination reviewed</span><span><Clock3 size={16}/> Schedule and status tracking</span><span><BarChart3 size={16}/> Reporting only when measured data exists</span></div>
    </section>

    <section className="dashboard-card" style={{marginBottom:22,border:"1px solid #fed7aa"}}>
      <div className="card-heading"><Sparkles color="#F97316"/><div><h2>AI Promotions Assistant</h2><p>Create campaign copy and creative briefs, get upload guidance, and receive conversion-improvement suggestions. AI suggestions never publish or pay for a campaign.</p></div></div>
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
      {!user&&<small>Sign in to use AI campaign assistance.</small>}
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
    </section>

    <div className="seller-dashboard">
      <section className="dashboard-card campaign-planner-card"><div className="card-heading"><Megaphone/><div><h2>Campaign planner</h2><p>Choose a package, select where your creative should appear, set dates and submit for review. Payment becomes available only after approval and confirmation of the final price.</p></div></div>
      {!approved&&<div className="form-message">Your company and campaign must be approved before payment is enabled. Once the approved payment is verified, the campaign launches or is scheduled for the selected start time. Campaigns can still be paused if a later safety or policy check finds a violation.</div>}
      <form className="form-stack campaign-planner-form" onSubmit={submitApplicationAndCampaign}>
        <div className="dashboard-card" style={{padding:16,marginBottom:8}}>
          <p className="muted-copy">{applications.some(app=>app.status==="pending")?"Your business application is pending review. You can update these details and edit your campaign before the review is complete.":applications.some(app=>app.status==="approved")?"Your business is approved. Confirm the business details below and submit or edit campaigns as needed.":"Complete these details together with your campaign in one submission."}</p>
          <div className="card-heading"><Building2/><div><h3 style={{margin:0}}>Business details</h3><p>Complete these details once; they will be submitted together with your campaign for review.</p></div></div>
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
        <label className="field-label">Advertising package<select value={campaign.packageId} onChange={e=>{const selected=campaignPackages.find(pkg=>pkg.id===e.target.value)||campaignPackages[1];setCampaign({...campaign,packageId:selected.id,placement:selected.placement,budget:String(selected.id==="homepage_banner"?selected.price:Math.round(selected.price*0.92*100)/100)});}} disabled={!canPlanCampaign}>{campaignPackages.map(pkg=><option value={pkg.id} key={pkg.id}>{pkg.name} · {pkg.days} days</option>)}</select><small className="muted-copy">{campaignPackages.find(pkg=>pkg.id===campaign.packageId)?.description||"Select a package to see its placement details."}</small></label>
        <label className="field-label">Where would you like your advertisement to appear?<select value={campaign.placement} onChange={e=>setCampaign({...campaign,placement:e.target.value})} disabled={!canPlanCampaign}>{Object.entries(placementNames).map(([value,label])=><option value={value} key={value}>{label}</option>)}</select><small className="muted-copy">The rate below updates for the placement you select. Final availability and price are confirmed during review.</small></label>
        <div className="dashboard-card" style={{padding:16}}>
          <div className="card-heading"><WalletCards/><div><h3 style={{margin:0}}>Selected placement rate</h3><p>Pricing is shown for your selected placement only.</p></div></div>
          {placementRates[campaign.placement]?.price ? <><strong style={{display:"block",fontSize:24}}>{money(placementRates[campaign.placement].price)}</strong><span className="muted-copy">Standard rate · {placementRates[campaign.placement].days} days</span>{campaign.placement === "top_strip" ? <p className="muted-copy">Reduced by 43% from the previous GHS 500 rate. The text-only carousel rate is GHS 285 for 7 days.</p> : <p className="muted-copy">Eligible launch discount: 8%. Estimated discounted rate: <strong>{money(Math.round(placementRates[campaign.placement].price*0.92*100)/100)}</strong>. Final quote and any applicable taxes or payment fees will be shown before payment.</p>}</> : <p className="muted-copy">{placementRates[campaign.placement]?.note || "A custom quote will be provided after review."}</p>}
        </div>
        <label className="field-label">Destination link (optional)<input type="url" placeholder="https://your-website.com/product-or-offer" value={campaign.destinationUrl} onChange={e=>setCampaign({...campaign,destinationUrl:e.target.value})} maxLength={1000} disabled={!canPlanCampaign || busy}/><small className="muted-copy">If provided, this link will be reviewed with your campaign and can direct shoppers to your website or offer.</small></label>
        <label className="field-label">Campaign objective<select value={campaign.objective} onChange={e=>setCampaign({...campaign,objective:e.target.value})} disabled={!canPlanCampaign}><option>Reach and brand awareness</option><option>Product discovery</option><option>Website traffic</option><option>Sales and promotions</option><option>Festival sponsorship</option><option>Wholesale enquiries</option></select></label>
        <div className="form-grid"><label className="field-label">Start date and time<input type="datetime-local" value={campaign.startAt} onChange={e=>setCampaign({...campaign,startAt:e.target.value})} required disabled={!canPlanCampaign}/></label><label className="field-label">End date and time<input type="datetime-local" value={campaign.endAt} onChange={e=>setCampaign({...campaign,endAt:e.target.value})} required disabled={!canPlanCampaign}/></label></div>
        <div className="form-grid"><label className="field-label">Estimated package budget (GHS)<input placeholder="Estimated package budget" type="number" min="0" step="0.01" value={campaign.budget} onChange={e=>setCampaign({...campaign,budget:e.target.value})} disabled={!canPlanCampaign}/><small className="muted-copy">You may adjust this estimate for review. The approved quote and checkout amount, when available, will be confirmed separately.</small></label><label className="field-label">{campaign.placement === "top_strip" ? "Carousel text (required)" : "Campaign image (required)"}{campaign.placement === "top_strip" ? <textarea placeholder="Enter the short message shoppers will see in the top carousel" value={campaign.creativeText} onChange={e=>setCampaign({...campaign,creativeText:e.target.value})} maxLength={180} required disabled={!canPlanCampaign || busy}/> : <AdvertisingTemplateStudio businessName={form.businessName} disabled={!canPlanCampaign || busy} onCreativeReady={(url, templateId) => { setCampaign(current => ({ ...current, creativeUrl: url, templateId })); setMessage("Banner preview accepted and saved to your campaign draft."); }} />}</label></div>
        <div className="dashboard-card" style={{padding:16}}>
          <div className="card-heading"><Eye/><div><h3 style={{margin:0}}>Campaign setup preview</h3><p>Preview the content shoppers will see in the selected placement.</p></div></div>
          {campaign.placement === "top_strip" && <div className="advertise-creative-preview"><p>{campaign.creativeText || "Your carousel text preview will appear here."}</p></div>}
          {campaign.placement !== "top_strip" && (campaign.creativeUrl.startsWith("https://") || campaign.creativeUrl.startsWith("data:image/")) && <div className="advertise-creative-preview"><Image src={campaign.creativeUrl} alt="Campaign image preview" loading="lazy" width={800} height={450} unoptimized style={{ width: "100%", height: "auto", objectFit: "contain" }} /></div>}
          {campaign.placement !== "top_strip" && campaign.creativeUrl && <button type="button" className="button" onClick={()=>setCampaign({...campaign,creativeUrl:""})} disabled={busy || uploadingCreative}>Remove selected image</button>}
          {uploadingCreative && <p className="muted-copy" role="status">Uploading and optimizing campaign image…</p>}
        </div>
        <div className="form-grid"><button className="button button-primary campaign-submit-button" disabled={busy||uploadingCreative||!canPlanCampaign}>{busy?(editingCampaignId?"Saving changes…":"Submitting for review…"):(editingCampaignId?"Save campaign changes":"Submit campaign for review")}</button>{editingCampaignId&&<button type="button" className="button" disabled={busy} onClick={()=>{setEditingCampaignId(null);setCampaign({name:"",packageId:"homepage_banner",placement:"top_strip",objective:"Reach and brand awareness",creativeUrl:"",creativeText:"",destinationUrl:"",startAt:"",endAt:"",budget:"285"});setError("");setMessage("Campaign editing cancelled.");}}>Cancel editing</button>}</div>
        <small className="muted-copy">Policy summary: campaigns must use lawful, accurate creative and assets you are authorised to use; sponsored content must be clearly labelled; prohibited, misleading or unsafe ads may be rejected or removed. Submission does not reserve inventory or purchase placement. Verified payment and automated eligibility checks trigger immediate launch or scheduling; campaigns may be paused or removed if subsequent policy checks identify a violation. Any final price, discount, payment processing fee and applicable tax will be shown before payment.</small>
      </form>
    </section>
    </div>

    {existingApplication && <section className="dashboard-card inventory-card"><div className="card-heading"><BarChart3/><div><h2>Campaign management</h2><p>Track real submissions, approval status and billing readiness. Performance metrics appear only when reliable measurement is available.</p></div></div>
      <div className="advertise-mini-cards">
        {[{label:"All campaigns",value:campaignCounts.all,status:"all"},{label:"Awaiting review",value:campaignCounts.pending_review,status:"pending_review"},{label:"Active",value:campaignCounts.active,status:"active"},{label:"Ended",value:campaignCounts.ended,status:"ended"}].map(item=><button type="button" key={item.status} onClick={()=>setCampaignStatusFilter(item.status)} className="dashboard-card" style={{textAlign:"left",cursor:"pointer",border:campaignStatusFilter===item.status?"2px solid var(--color-primary,#e87518)":undefined}}><small>{item.label}</small><strong style={{display:"block",fontSize:24}}>{item.value}</strong></button>)}
      </div>
      <div className="form-grid" style={{margin:"16px 0"}}>
        <label className="field-label">Search campaigns<input value={campaignSearch} onChange={e=>setCampaignSearch(e.target.value)} placeholder="Search by name, placement or objective"/></label>
        <label className="field-label">Filter status<select value={campaignStatusFilter} onChange={e=>setCampaignStatusFilter(e.target.value)}><option value="all">All statuses</option><option value="pending_review">Pending review</option><option value="approved">Approved</option><option value="active">Active</option><option value="scheduled">Scheduled</option><option value="paused">Paused</option><option value="ended">Ended</option><option value="rejected">Rejected</option></select></label>
      </div>
      {campaigns.length===0?<div className="loading-card">No campaigns submitted yet.</div>:filteredCampaigns.length===0?<div className="loading-card">No campaigns match this search or status filter.</div>:<div className="advertise-status-list">{filteredCampaigns.map(c=><div className="advertise-status-row" key={c._id}><span><b>{c.name}</b><small>{placementNames[c.placement]||c.placement} · {new Date(c.startAt).toLocaleString()}</small></span><span className={`status-pill status-${c.status}`}>{c.status.replaceAll("_"," ")}</span><span>{money(c.budget)}</span><small>Billing: {c.billingStatus}</small>{c.reviewNote&&<small>{c.reviewNote}</small>}{c.status==="approved"&&c.billingStatus!=="paid"&&<div style={{display:"flex",gap:8,flexWrap:"wrap"}}><button type="button" className="button button-primary" disabled={paymentBusyId===c._id} onClick={()=>void startCampaignPayment(c._id)}>{paymentBusyId===c._id?"Opening checkout…":"Pay with Paystack"}</button></div>}{c.billingStatus==="paid"&&<small>Payment confirmed. Campaign status: {c.status.replaceAll("_"," ")}.</small>}{(["pending_review","rejected"].includes(c.status))&&<button type="button" className="button" disabled={busy} onClick={()=>{setEditingCampaignId(c._id);setCampaign({name:c.name,packageId:"homepage_banner",placement:c.placement,templateId:c.templateId || "hero-sale",objective:c.objective,creativeUrl:c.creativeUrl||"",creativeText:c.creativeText||"",destinationUrl:c.destinationUrl||"",startAt:toLocalDateTimeInput(c.startAt),endAt:toLocalDateTimeInput(c.endAt),budget:c.budget==null?"":String(c.budget)});setError("");setMessage(`Editing “${c.name}”. Save your changes to resubmit it for review.`);window.scrollTo({top:0,behavior:"smooth"});}}>Edit campaign</button>}</div>)}</div>}
    </section>}
  </div></main>;
}
