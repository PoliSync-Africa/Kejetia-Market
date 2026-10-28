"use client";

import { FormEvent, useEffect, useState } from "react";
import Link from "next/link";
import { ArrowLeft, BarChart3, Building2, CalendarDays, CheckCircle2, Megaphone, ShieldCheck, Sparkles, Search, Eye, WalletCards, Target, Clock3 } from "lucide-react";

type Application = { _id: string; businessName: string; country: string; category: string; status: string; createdAt: string; reviewNote?: string };
type Campaign = { _id: string; name: string; placement: string; objective: string; status: string; billingStatus: string; startAt: string; endAt: string; budget?: number | null; reviewNote?: string };

const campaignPackages = [
  { id: "category_banner", name: "Category banner", price: 250, days: 7, placement: "category_feature", description: "Image-led banner at the top of a relevant category page." },
  { id: "homepage_banner", name: "Homepage media carousel", price: 500, days: 7, placement: "top_strip", description: "Rotating image or video creative in the homepage media carousel." },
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

export default function AdvertisePage() {
  const [form,setForm] = useState({businessName:"",contactName:"",email:"",phone:"",country:"Ghana",category:"Retail / Consumer brand",website:"",registrationNumber:"",objective:"Reach and brand awareness"});
  const [campaign,setCampaign] = useState({name:"",packageId:"homepage_banner",placement:"top_strip",objective:"Reach and brand awareness",creativeUrl:"",destinationUrl:"",startAt:"",endAt:"",budget:"500"});
  const [applications,setApplications] = useState<Application[]>([]);
  const [campaigns,setCampaigns] = useState<Campaign[]>([]);
  const [user,setUser] = useState<{firstName:string;role:string;sellerStatus?:string}|null>(null);
  const [busy,setBusy] = useState(false);
  const [message,setMessage] = useState("");
  const [error,setError] = useState("");
  const [applicationConsent,setApplicationConsent] = useState(false);
  const [campaignSearch,setCampaignSearch] = useState("");
  const [campaignStatusFilter,setCampaignStatusFilter] = useState("all");

  async function load() {
    try {
      const [me,apps,camps] = await Promise.all([
        fetch("/api/auth/me",{cache:"no-store"}),
        fetch("/api/advertising/applications",{cache:"no-store"}),
        fetch("/api/advertising/campaigns",{cache:"no-store"})
      ]);
      if (me.ok) { const payload=await me.json(); setUser(payload.user); }
      if (apps.ok) { const payload=await apps.json(); setApplications(payload.items||[]); }
      if (camps.ok) { const payload=await camps.json(); setCampaigns(payload.items||[]); }
    } catch { setError("Unable to connect. Please try again."); }
  }
  useEffect(()=>{void load()},[]);

  async function submitApplication(e:FormEvent) {
    e.preventDefault();
    if (!canUseAdvertiserPortal) { setError("The advertiser portal is available to buyer and seller accounts only. Staff and Super Admin must use their assigned administrative tools."); return; }
    setBusy(true);setMessage("");setError("");
    try {
      const response=await fetch("/api/advertising/applications",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify(form)});
      const payload=await response.json().catch(()=>({}));
      if(!response.ok){setError(payload.error||"Application could not be submitted.");return;}
      setMessage(payload.message||"Application submitted.");await load();
    } catch { setError("Unable to connect. Please try again."); }
    finally { setBusy(false); }
  }

  async function submitApplicationAndCampaign(e:FormEvent) {
    e.preventDefault();
    if (!canUseAdvertiserPortal) { setError("The advertiser portal is available to buyer and seller accounts only. Staff and Super Admin must use their assigned administrative tools."); return; }
    setBusy(true);setMessage("");setError("");
    try {
      const existingApplication = applications.find(app=>app.status==="pending"||app.status==="approved");
      if (!existingApplication && (!form.businessName.trim() || !form.contactName.trim() || !form.country.trim() || !form.category.trim() || (!form.email.trim() && !form.phone.trim()))) {
        setError("Complete the required company application fields first.");return;
      }
      if (!existingApplication && !applicationConsent) { setError("Confirm that you are authorised to represent this business.");return; }
      if (!campaign.name.trim() || !campaign.startAt || !campaign.endAt) { setError("Enter a campaign name, start date and end date.");return; }
      if (new Date(campaign.endAt) <= new Date(campaign.startAt)) { setError("The campaign end date must be after its start date.");return; }
      if (!existingApplication) {
        const appResponse = await fetch("/api/advertising/applications",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify(form)});
        const appPayload = await appResponse.json().catch(()=>({}));
        const existingPendingApplication = appResponse.status === 409 && ["pending","approved"].includes(appPayload.status);
        if (!appResponse.ok && !existingPendingApplication) { setError(appPayload.error||"Company application could not be submitted.");return; }
      }
      const campaignResponse = await fetch("/api/advertising/campaigns",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({...campaign,budget:campaign.budget===""?null:Number(campaign.budget)})});
      const campaignPayload = await campaignResponse.json().catch(()=>({}));
      if (!campaignResponse.ok) {
        setError("Your company application is saved, but the campaign was not submitted: "+(campaignPayload.error||"please review the campaign details."));
        await load();return;
      }
      setMessage("Company application and campaign have both been submitted for review. The campaign will not run unless it is approved and billing is configured.");
      setCampaign({name:"",packageId:"homepage_banner",placement:"top_strip",objective:"Reach and brand awareness",creativeUrl:"",destinationUrl:"",startAt:"",endAt:"",budget:"500"});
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
    <Link href="/" className="back-link"><ArrowLeft size={16}/> Kejetia Market</Link>
    <div className="page-title"><div><span className="section-kicker">KEJETIA MARKET FOR BUSINESS</span><h1>Put your brand in the market.</h1><p>Reach shoppers with clear, measurable advertising — backed by review and transparent campaign status.</p></div><span className="account-role"><Megaphone size={15}/> Advertiser portal</span></div>
    <section className="dashboard-card" style={{marginBottom:22}}>
      <div className="card-heading"><Megaphone/><div><h2>Advertising rates &amp; placement guide</h2><p>Published rates are in Ghana cedis (GHS). Select the package that matches your goal; the final placement is subject to creative review, inventory availability and written approval.</p></div></div>
      <div className="advertise-mini-cards">
        {[
          {name:"Product promotion · 7 days",price:50},
          {name:"Product promotion · 14 days",price:90},
          {name:"Product promotion · 30 days",price:170},
          {name:"Category banner · 7 days",price:250},
          {name:"Homepage media carousel · 7 days",price:500},
          {name:"Business campaign · 7 days",price:1000},
          {name:"Monthly brand campaign · 30 days",price:1500},
          {name:"Multi-placement · 30 days",price:3000}
        ].map(pkg=><div key={pkg.name}><b>{pkg.name}</b><small><s>{money(pkg.price)}</s> <strong>{money(Math.round(pkg.price*0.92*100)/100)}</strong> with eligible 8% launch discount</small></div>)}
      </div>
      <div className="advertise-points"><span><CheckCircle2 size={16}/> Category banner: GHS 250 / 7 days</span><span><CheckCircle2 size={16}/> Homepage media carousel: GHS 500 / 7 days</span><span><CheckCircle2 size={16}/> Enterprise campaigns: custom quote available</span></div><p className="muted-copy">Eligible launch packages receive an 8% discount. Advertising is billed separately from the standard 2% marketplace commission and any seller-specific commission rate. Payment processing fees and applicable taxes are separate and must be disclosed before payment. CPC/CPM buying is not currently available while measurement and billing controls are being finalized. Campaign submission is not a purchase or guarantee of impressions, clicks, reach or sales.</p>
    </section>
    <section className="dashboard-card" style={{marginBottom:22}}>
      <div className="advertise-hero-grid"><div><span className="section-kicker">GROW WITH KEJETIA</span><h2>More discovery.<br/>More opportunity.</h2><p>Apply as a company, submit campaigns and keep your advertising work in one place. Every campaign is reviewed before it can be shown.</p><div className="advertise-points"><span><ShieldCheck size={17}/> Verified businesses</span><span><BarChart3 size={17}/> Campaign reporting</span><span><Sparkles size={17}/> Festival sponsorships</span></div></div><div className="advertise-mini-cards"><div><Building2/><b>Business advertising</b><small>Company and brand campaigns</small></div><div><CalendarDays/><b>Kejetia Big Market Festival</b><small>Signature event sponsorship</small></div><div><CheckCircle2/><b>Reviewed placements</b><small>Clear approval and status</small></div></div></div>
    </section>

    {error&&<div className="form-message form-error" role="alert">{error}</div>}{message&&<div className="form-message" role="status">{message}</div>}
    {!user&&<div className="form-message">Please <Link href="/account" className="text-link">sign in or create an account</Link> before submitting a company application.</div>}
    {user && !canUseAdvertiserPortal && <div className="form-message form-error" role="alert">This portal is for buyer and seller accounts. Staff and Super Admin accounts must use their assigned review and administration tools. Suspended seller accounts must contact support for review.</div>}

    <section className="dashboard-card" style={{marginBottom:22}}>
      <div className="card-heading"><Target/><div><h2>Choose the right advertising placement</h2><p>Plan for your audience and campaign objective. Final availability and price are confirmed during review.</p></div></div>
      <div className="advertise-mini-cards">
        {[
          {icon:<Eye size={20}/>,name:"Homepage media carousel",detail:"High-visibility image or video creative",placement:"top_strip"},
          {icon:<Search size={20}/>,name:"Sponsored search",detail:"Reach shoppers exploring relevant terms",placement:"sponsored_search"},
          {icon:<Building2 size={20}/>,name:"Category feature",detail:"Showcase a brand in a relevant category",placement:"category_feature"},
          {icon:<CalendarDays size={20}/>,name:"Festival takeover",detail:"Time-bound seasonal brand campaign",placement:"festival_takeover"},
          {icon:<WalletCards size={20}/>,name:"Deals and coupons",detail:"Promote an offer with a clear call to action",placement:"deals_coupon"},
          {icon:<BarChart3 size={20}/>,name:"Wholesale spotlight",detail:"Reach business and bulk-buying customers",placement:"wholesale_spotlight"}
        ].map(item=><button type="button" key={item.placement} className="dashboard-card" style={{textAlign:"left",cursor:"pointer",minWidth:0}} onClick={()=>setCampaign({...campaign,placement:item.placement})}><span style={{display:"inline-flex",marginBottom:8}}>{item.icon}</span><b style={{display:"block"}}>{item.name}</b><small>{item.detail}</small><small style={{display:"block",marginTop:8,color:"var(--color-primary,#e87518)"}}>Select placement</small></button>)}
      </div>
      <div className="advertise-points"><span><ShieldCheck size={16}/> Creative and destination reviewed</span><span><Clock3 size={16}/> Schedule and status tracking</span><span><BarChart3 size={16}/> Reporting only when measured data exists</span></div>
    </section>

    <div className="seller-dashboard">
      <section className="dashboard-card"><div className="card-heading"><Building2/><div><h2>Company application</h2><p>Tell us who you represent. Applications are reviewed by Kejetia Market.</p></div></div>
      {applications.length>0&&<div className="advertise-status-list">{applications.map(app=><div className="advertise-status-row" key={app._id}><span><b>{app.businessName}</b><small>{app.category} · {app.country}</small></span><span className={`status-pill status-${app.status}`}>{app.status.replaceAll("_"," ")}</span>{app.reviewNote&&<small>{app.reviewNote}</small>}</div>)}</div>}
      <form className="form-stack" onSubmit={submitApplication}>
        <input placeholder="Legal business / brand name" value={form.businessName} onChange={e=>setForm({...form,businessName:e.target.value})} required maxLength={160}/>
        <input placeholder="Contact person" value={form.contactName} onChange={e=>setForm({...form,contactName:e.target.value})} required maxLength={120}/>
        <div className="form-grid"><input placeholder="Business email" type="email" value={form.email} onChange={e=>setForm({...form,email:e.target.value})}/><input placeholder="Business phone" type="tel" value={form.phone} onChange={e=>setForm({...form,phone:e.target.value})}/></div>
        <div className="form-grid"><input placeholder="Country" value={form.country} onChange={e=>setForm({...form,country:e.target.value})} required/><select value={form.category} onChange={e=>setForm({...form,category:e.target.value})}><option>Retail / Consumer brand</option><option>Manufacturer / Wholesaler</option><option>Technology / Electronics</option><option>Finance / Telecom / Delivery</option><option>Professional services</option><option>Agency representing a client</option><option>Other</option></select></div>
        <input placeholder="Business website (optional)" type="url" value={form.website} onChange={e=>setForm({...form,website:e.target.value})}/>
        <input placeholder="Business registration number (if applicable)" value={form.registrationNumber} onChange={e=>setForm({...form,registrationNumber:e.target.value})}/>
        <select value={form.objective} onChange={e=>setForm({...form,objective:e.target.value})}><option>Reach and brand awareness</option><option>Product discovery</option><option>Website traffic</option><option>Sales and promotions</option><option>Festival sponsorship</option><option>Wholesale enquiries</option></select>
        <label className="advertise-consent"><input type="checkbox" required checked={applicationConsent} onChange={e=>setApplicationConsent(e.target.checked)}/> I confirm that I am authorised to represent this business and agree to advertising review and platform policies.</label>
        <button className="button button-primary" disabled={busy||!canUseAdvertiserPortal}>{busy?"Submitting…":"Submit company application"}</button>
      </form>
    </section>

    <section className="dashboard-card campaign-planner-card"><div className="card-heading"><Megaphone/><div><h2>Campaign planner</h2><p>Choose a package, select where your creative should appear, set campaign dates and submit it for review. No payment is taken through this form.</p></div></div>
      {!approved&&<div className="form-message">You can submit a company application and campaign together. Both will wait for review; campaign delivery remains disabled until approval and billing setup.</div>}
      <form className="form-stack campaign-planner-form" onSubmit={submitApplicationAndCampaign}>
        <input placeholder="Campaign name" value={campaign.name} onChange={e=>setCampaign({...campaign,name:e.target.value})} required maxLength={120} disabled={!canPlanCampaign}/>
        <label className="field-label">Advertising package<select value={campaign.packageId} onChange={e=>{const selected=campaignPackages.find(pkg=>pkg.id===e.target.value)||campaignPackages[1];setCampaign({...campaign,packageId:selected.id,placement:selected.placement,budget:String(Math.round(selected.price*0.92*100)/100)});}} disabled={!canPlanCampaign}>{campaignPackages.map(pkg=><option value={pkg.id} key={pkg.id}>{pkg.name} · {pkg.days} days · GHS {pkg.price.toLocaleString("en-GH")} regular</option>)}</select><small className="muted-copy">{campaignPackages.find(pkg=>pkg.id===campaign.packageId)?.description||"Select a package to see its placement details."}</small><small className="muted-copy">Eligible launch discount: 8%. Estimated discounted package price: <strong>{money(Math.round((campaignPackages.find(pkg=>pkg.id===campaign.packageId)?.price||500)*0.92*100)/100)}</strong>. This is an estimate, not a payment request.</small></label>
        <label className="field-label">Where would you like your advertisement to appear?<select value={campaign.placement} onChange={e=>setCampaign({...campaign,placement:e.target.value})} disabled={!canPlanCampaign}>{Object.entries(placementNames).map(([value,label])=><option value={value} key={value}>{label}</option>)}</select><small className="muted-copy">Category banner means an image-led banner above listings in a relevant category. Homepage media carousel means a rotating image/video promotion on the main homepage. Final placement depends on the package selected and approval. The planner currently supports fixed-package requests; CPC/CPM campaigns are disabled.</small></label>
        <label className="field-label">Campaign objective<select value={campaign.objective} onChange={e=>setCampaign({...campaign,objective:e.target.value})} disabled={!canPlanCampaign}><option>Reach and brand awareness</option><option>Product discovery</option><option>Website traffic</option><option>Sales and promotions</option><option>Festival sponsorship</option><option>Wholesale enquiries</option></select></label>
        <div className="form-grid"><label className="field-label">Start date and time<input type="datetime-local" value={campaign.startAt} onChange={e=>setCampaign({...campaign,startAt:e.target.value})} required disabled={!canPlanCampaign}/></label><label className="field-label">End date and time<input type="datetime-local" value={campaign.endAt} onChange={e=>setCampaign({...campaign,endAt:e.target.value})} required disabled={!canPlanCampaign}/></label></div>
        <div className="form-grid"><label className="field-label">Estimated package budget (GHS)<input placeholder="Estimated package budget" type="number" min="0" step="0.01" value={campaign.budget} onChange={e=>setCampaign({...campaign,budget:e.target.value})} disabled={!canPlanCampaign}/><small className="muted-copy">You may adjust this estimate for review. The approved quote and checkout amount, when available, will be confirmed separately.</small></label><input placeholder="Creative image or video URL (MP4/WebM, optional)" type="url" value={campaign.creativeUrl} onChange={e=>setCampaign({...campaign,creativeUrl:e.target.value})} disabled={!canPlanCampaign}/></div>
        <input placeholder="Destination URL (optional)" type="url" value={campaign.destinationUrl} onChange={e=>setCampaign({...campaign,destinationUrl:e.target.value})} disabled={!canPlanCampaign}/>
        <small className="muted-copy">Use a direct HTTPS video file URL (MP4/WebM) for a motion ad, or an image URL for a static creative. Use only brand assets you are authorised to advertise.</small>
        <div className="dashboard-card" style={{padding:16}}>
          <div className="card-heading"><Eye/><div><h3 style={{margin:0}}>Campaign setup preview</h3><p>Review the placement, objective and creative destination before submission.</p></div></div>
          {campaign.creativeUrl.trim() && /^https:\/\//i.test(campaign.creativeUrl.trim()) && <div className="advertise-creative-preview">
            {/\.(mp4|webm)(?:[?#].*)?$/i.test(campaign.creativeUrl.trim())
              ? <video controls playsInline preload="metadata" aria-label="Campaign video creative preview"><source src={campaign.creativeUrl.trim()} /></video>
              : <img src={campaign.creativeUrl.trim()} alt="Campaign advertising creative preview" loading="lazy" />}
            <div><strong>Creative preview</strong><small>Check the artwork on mobile and desktop before submitting. Your ad remains subject to review.</small></div>
          </div>}

          <div style={{display:"grid",gridTemplateColumns:"repeat(auto-fit,minmax(180px,1fr))",gap:12}}>
            <div><small className="muted-copy">Placement</small><strong style={{display:"block"}}>{placementNames[campaign.placement]||campaign.placement}</strong></div>
            <div><small className="muted-copy">Objective</small><strong style={{display:"block"}}>{campaign.objective}</strong></div>
            <div><small className="muted-copy">Estimated package budget</small><strong style={{display:"block"}}>{money(campaign.budget===""?null:Number(campaign.budget))}</strong></div>
          </div>
          {campaign.creativeUrl && <p className="muted-copy" style={{overflowWrap:"anywhere",marginTop:10}}>Creative URL: {campaign.creativeUrl}</p>}
          {campaign.destinationUrl && <p className="muted-copy" style={{overflowWrap:"anywhere"}}>Destination: {campaign.destinationUrl}</p>}
          <small className="muted-copy">This is a setup summary, not a live ad rendering or a guarantee that the selected inventory is available.</small>
        </div>
        <button className="button button-primary campaign-submit-button" disabled={busy||!canPlanCampaign}>{busy?"Submitting for review…":"Submit company + campaign for review"}</button>
        <small className="muted-copy">Policy summary: campaigns must use lawful, accurate creative and assets you are authorised to use; sponsored content must be clearly labelled; prohibited, misleading or unsafe ads may be rejected or removed. Submission does not reserve inventory or purchase placement. The company and campaign are reviewed separately. Campaign delivery starts only after approval, availability confirmation and activation of a secure billing workflow. Any final price, discount, payment processing fee and applicable tax will be shown before payment.</small>
      </form>
    </section>
    </div>

    <section className="dashboard-card inventory-card"><div className="card-heading"><BarChart3/><div><h2>Campaign management</h2><p>Track real submissions, approval status and billing readiness. Performance metrics appear only when reliable measurement is available.</p></div></div>
      <div className="advertise-mini-cards">
        {[{label:"All campaigns",value:campaignCounts.all,status:"all"},{label:"Awaiting review",value:campaignCounts.pending_review,status:"pending_review"},{label:"Active",value:campaignCounts.active,status:"active"},{label:"Ended",value:campaignCounts.ended,status:"ended"}].map(item=><button type="button" key={item.status} onClick={()=>setCampaignStatusFilter(item.status)} className="dashboard-card" style={{textAlign:"left",cursor:"pointer",border:campaignStatusFilter===item.status?"2px solid var(--color-primary,#e87518)":undefined}}><small>{item.label}</small><strong style={{display:"block",fontSize:24}}>{item.value}</strong></button>)}
      </div>
      <div className="form-grid" style={{margin:"16px 0"}}>
        <label className="field-label">Search campaigns<input value={campaignSearch} onChange={e=>setCampaignSearch(e.target.value)} placeholder="Search by name, placement or objective"/></label>
        <label className="field-label">Filter status<select value={campaignStatusFilter} onChange={e=>setCampaignStatusFilter(e.target.value)}><option value="all">All statuses</option><option value="pending_review">Pending review</option><option value="approved">Approved</option><option value="active">Active</option><option value="paused">Paused</option><option value="ended">Ended</option><option value="rejected">Rejected</option></select></label>
      </div>
      {campaigns.length===0?<div className="loading-card">No campaigns submitted yet.</div>:filteredCampaigns.length===0?<div className="loading-card">No campaigns match this search or status filter.</div>:<div className="advertise-status-list">{filteredCampaigns.map(c=><div className="advertise-status-row" key={c._id}><span><b>{c.name}</b><small>{placementNames[c.placement]||c.placement} · {new Date(c.startAt).toLocaleString()}</small></span><span className={`status-pill status-${c.status}`}>{c.status.replaceAll("_"," ")}</span><span>{money(c.budget)}</span><small>Billing: {c.billingStatus}</small>{c.reviewNote&&<small>{c.reviewNote}</small>}</div>)}</div>}
    </section>
  </div></main>;
}
