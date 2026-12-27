"use client";

import { useCallback, useEffect, useState } from "react";
import BusinessEventsPanel from "./BusinessEventsPanel";
import Link from "next/link";
import AdvertisingTemplateControls from "./AdvertisingTemplateControls";
import { ArrowLeft, Activity, AlertTriangle, BadgeCheck, Building2, CalendarClock, CircleDollarSign, Eye, Megaphone, Pause, Play, Plus, RefreshCw, ShieldAlert, Square, Trash2, TriangleAlert } from "lucide-react";

type Campaign = { _id: string; name?: string; businessName?: string; placement?: string; objective?: string; status: string; billingStatus?: string; budget?: number | null; currency?: string; startAt?: string; endAt?: string; pricingApprovedAt?: string | null; reviewNote?: string; creativeText?: string; creativeUrl?: string; destinationUrl?: string; ctaType?: string; ctaTarget?: string; payment?: { reference?: string; amount?: number; initializedAt?: string; manualVerification?: { evidenceReference?: string } } };
const ctaLabels: Record<string, string> = { website: "Website", message: "Message", call: "Call", whatsapp: "WhatsApp" };
type Investigation = { _id: string; campaignId?: string; campaignName?: string; reason: string; evidenceSummary: string; evidenceRefs: string[]; status: string; outcome?: string | null; openedAt?: string; resolutionNote?: string };
type SeasonalKey = "black-friday" | "akwaaba" | "christmas" | "eid" | "akwasidae" | "lucky-day-sales" | "bronya-akyedee" | "otekokooso" | "opemsuo";
type ScheduleEntry = { key: SeasonalKey; startsAt: string; endsAt: string };
type CalendarPayload = { schedule: ScheduleEntry[]; options: { key: SeasonalKey; label: string }[]; updatedAt?: string | null };
type Payload = { campaigns: Campaign[]; investigations: Investigation[]; businessAccounts?: { items: Array<{ _id: string; businessName?: string; category?: string; country?: string; status?: string; createdAt?: string; updatedAt?: string }> }; pagination: { pageSize: number; campaigns: { page: number; total: number; totalPages: number }; investigations: { page: number; total: number; totalPages: number } }; metrics: { campaignCount: number; statusCounts: Record<string, number>; billingCounts: Record<string, number>; paidBudgetGhs: number; paidCampaignsOtherCurrencyCount: number; businessAccounts?: { total: number; statusCounts: Record<string, number> }; performance: { impressions: number | null; clicks: number | null; conversions: number | null; ctr?: number; metricBasis?: string; note: string } } };

const money = (value: number, currency = "GHS") => new Intl.NumberFormat("en-GH", { style: "currency", currency }).format(value);
const date = (value?: string) => value ? new Date(value).toLocaleString() : "—";

export default function AdvertisingControlCentre() {
  const [data, setData] = useState<Payload | null>(null);
  const [message, setMessage] = useState("Loading advertising records…");
  const [busy, setBusy] = useState("");
  const [campaignFilter, setCampaignFilter] = useState("all");
  const [caseFilter, setCaseFilter] = useState("all");
  const [campaignPage, setCampaignPage] = useState(1);
  const [investigationPage, setInvestigationPage] = useState(1);
  const [campaignId, setCampaignId] = useState("");
  const [reason, setReason] = useState("");
  const [evidenceSummary, setEvidenceSummary] = useState("");
  const [evidenceRefs, setEvidenceRefs] = useState("");
  const [caseId, setCaseId] = useState("");
  const [caseStatus, setCaseStatus] = useState("reviewing");
  const [caseOutcome, setCaseOutcome] = useState("inconclusive");
  const [caseNote, setCaseNote] = useState("");
  const [calendar, setCalendar] = useState<CalendarPayload>({ schedule: [], options: [] });
  const [calendarKey, setCalendarKey] = useState<SeasonalKey>("eid");
  const [calendarStart, setCalendarStart] = useState("");
  const [calendarEnd, setCalendarEnd] = useState("");
  const [calendarReason, setCalendarReason] = useState("");
  const [calendarBusy, setCalendarBusy] = useState(false);
  const [createBusy, setCreateBusy] = useState(false);

  const load = useCallback(async () => {
    setMessage("Refreshing records…");
    try {
      const params = new URLSearchParams({ campaignPage: String(campaignPage), investigationPage: String(investigationPage) });
      const response = await fetch(`/api/super-admin/advertising?${params.toString()}`, { cache: "no-store" });
      const payload = await response.json().catch(() => ({}));
      if (!response.ok) { setMessage(payload.error || "Could not load advertising control centre. Complete Super Admin MFA verification and try again."); return; }
      setData(payload as Payload);
      setMessage("");
    } catch {
      setMessage("Could not reach the advertising control API. Try refreshing.");
    }
  }, [campaignPage, investigationPage]);
  useEffect(() => { void load(); }, [load]);

  const loadCalendar = useCallback(async () => {
    try {
      const response = await fetch("/api/super-admin/featured-promotion-calendar", { cache: "no-store" });
      const payload = await response.json().catch(() => ({}));
      if (response.ok) setCalendar({ schedule: Array.isArray(payload.schedule) ? payload.schedule : [], options: Array.isArray(payload.options) ? payload.options : [], updatedAt: payload.updatedAt });
      else setMessage(payload.error || "Could not load the seasonal promotion calendar.");
    } catch { setMessage("Could not reach the seasonal promotion calendar API."); }
  }, []);
  useEffect(() => { void loadCalendar(); }, [loadCalendar]);

  function addCalendarEntry() {
    if (!calendarStart || !calendarEnd || new Date(calendarEnd) <= new Date(calendarStart)) {
      setMessage("Choose a valid start and end time for the seasonal promotion.");
      return;
    }
    setCalendar(current => ({ ...current, schedule: [...current.schedule, { key: calendarKey, startsAt: new Date(calendarStart).toISOString(), endsAt: new Date(calendarEnd).toISOString() }].sort((a,b) => Date.parse(a.startsAt)-Date.parse(b.startsAt)) }));
    setCalendarStart(""); setCalendarEnd(""); setMessage("");
  }

  async function saveCalendar() {
    if (calendarReason.trim().length < 8) { setMessage("Add an audit reason of at least 8 characters before saving the promotion calendar."); return; }
    setCalendarBusy(true);
    try {
      const response = await fetch("/api/super-admin/featured-promotion-calendar", { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ schedule: calendar.schedule, reason: calendarReason }) });
      const payload = await response.json().catch(() => ({}));
      if (!response.ok) { setMessage(payload.error || "Could not save the seasonal promotion calendar."); return; }
      setCalendar(current => ({ ...current, schedule: payload.schedule || current.schedule }));
      setCalendarReason(""); setMessage("Seasonal promotion calendar saved and audited.");
      await loadCalendar();
    } catch { setMessage("Calendar save failed. Refresh and verify the saved schedule before retrying."); }
    finally { setCalendarBusy(false); }
  }

  async function lifecycle(item: Campaign, action: "pause" | "resume" | "end") {
    const promptText = action === "pause" ? "Reason for pausing this campaign (minimum 10 characters):" : action === "resume" ? "Reason for resuming this campaign (minimum 10 characters):" : "Reason for ending this campaign (minimum 10 characters):";
    const note = window.prompt(promptText);
    if (note === null) return;
    if (note.trim().length < 10) { setMessage("Enter an audit reason of at least 10 characters."); return; }
    setBusy(item._id);
    try {
      const response = await fetch("/api/super-admin/advertising", { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ id: item._id, action, note }) });
      const payload = await response.json().catch(() => ({}));
      if (!response.ok) { setMessage(payload.error || "Campaign lifecycle change failed."); return; }
      setMessage(`Campaign status updated to ${payload.status}.`);
      await load();
    } catch { setMessage("Campaign lifecycle request failed. Refresh and verify the current status."); }
    finally { setBusy(""); }
  }

  async function campaignAdminAction(item: Campaign, action: "approve" | "reject" | "publish_free" | "edit" | "confirm_manual_payment") {
    let body: Record<string, unknown> = { id: item._id, action };
    if (action === "edit") {
      const name = window.prompt("Campaign name:", item.name || "");
      if (name === null) return;
      const objective = window.prompt("Campaign objective:", item.objective || "");
      if (objective === null) return;
      const placement = window.prompt("Placement (top_strip, homepage_spotlight, sponsored_search, sponsored_product, category_feature, brand_store, festival_takeover, deals_coupon, wholesale_spotlight):", item.placement || "top_strip");
      if (placement === null) return;
      const budget = window.prompt("Final campaign price in GHS (positive for paid campaigns; use Publish free for waived campaigns):", String(item.budget ?? ""));
      if (budget === null) return;
      if (budget.trim() === "" || !Number.isFinite(Number(budget)) || (Number(budget) <= 0 && item.billingStatus !== "admin_comped")) { setMessage("Enter a positive campaign price, or use Publish free for a waived campaign."); return; }
      const startAt = window.prompt("Start date/time (ISO format):", item.startAt ? new Date(item.startAt).toISOString() : "");
      if (startAt === null) return;
      const endAt = window.prompt("End date/time (ISO format):", item.endAt ? new Date(item.endAt).toISOString() : "");
      if (endAt === null) return;
      const creativeText = window.prompt("Carousel text (required for top_strip; otherwise leave blank):", item.creativeText || "");
      if (creativeText === null) return;
      const creativeUrl = window.prompt("Secure R2 campaign image URL (required when replacing an image or changing placement; leave blank to preserve the current creative):", "");
      if (creativeUrl === null) return;
      const ctaType = window.prompt("Action for shoppers (website, message, call or whatsapp):", item.ctaType || "website");
      if (ctaType === null) return;
      const ctaTarget = window.prompt("Action details — website link, Ghana phone or WhatsApp number, or the live listing ID for Message (leave blank for a website promotion with no link):", item.ctaTarget || item.destinationUrl || "");
      if (ctaTarget === null) return;
      body = { ...body, name, objective, placement, budget: Number(budget), startAt, endAt, creativeText, ctaType: ctaType.trim().toLowerCase(), ctaTarget: ctaTarget.trim(), ...(creativeUrl.trim() ? { creativeUrl } : {}) };
    }
    if (action === "confirm_manual_payment") {
      const evidenceReference = window.prompt("Payment evidence reference from the advertiser's report (for example the Paystack reference or mobile money transaction ID):", item.payment?.reference || "");
      if (evidenceReference === null) return;
      if (evidenceReference.trim().length < 6) { setMessage("Enter the payment evidence reference from the advertiser's report."); return; }
      body = { ...body, evidenceReference: evidenceReference.trim() };
    }
    const note = window.prompt(action === "confirm_manual_payment" ? "Describe the evidence you reviewed — receipt, SMS or statement, and the amount (minimum 20 characters):" : action === "publish_free" ? "Reason for waiving the advertising fee and publishing this campaign for free (minimum 10 characters):" : action === "approve" ? "Approval note (minimum 10 characters):" : action === "reject" ? "Reason for rejecting this campaign (minimum 10 characters):" : "Reason for editing this campaign (minimum 10 characters):");
    if (note === null) return;
    if (note.trim().length < (action === "confirm_manual_payment" ? 20 : 10)) { setMessage(action === "confirm_manual_payment" ? "Describe the evidence you reviewed in at least 20 characters." : "Enter an audit reason of at least 10 characters."); return; }
    body.note = note;
    setBusy(item._id);
    try {
      const response = await fetch("/api/super-admin/advertising", { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
      const payload = await response.json().catch(() => ({}));
      if (!response.ok) { setMessage(payload.error || "Campaign action failed."); return; }
      setMessage(action === "confirm_manual_payment" ? `Payment confirmed from the reviewed evidence and recorded. Campaign is now ${payload.status}.` : action === "publish_free" ? "Campaign published with an audited Super Admin fee waiver; no payment was recorded." : `Campaign updated to ${payload.status}.`);
      await load();
    } catch { setMessage("Campaign action failed. Refresh and verify its current state before retrying."); }
    finally { setBusy(""); }
  }

  async function createPlatformCampaign(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const formElement = event.currentTarget;
    const form = new FormData(formElement);
    const body = Object.fromEntries(form.entries());
    body.action = "create_campaign";
    setCreateBusy(true);
    try {
      const response = await fetch("/api/super-admin/advertising", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
      const payload = await response.json().catch(() => ({}));
      if (!response.ok) { setMessage(payload.error || "Could not create campaign."); return; }
      formElement.reset();
      setMessage("Platform campaign draft created. Review it and then approve or publish free.");
      await load();
    } catch { setMessage("Campaign creation failed. Verify records before retrying."); }
    finally { setCreateBusy(false); }
  }

  async function openInvestigation(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const refs = evidenceRefs.split("\n").map(value => value.trim()).filter(Boolean);
    setBusy("new-case");
    try {
      const response = await fetch("/api/super-admin/advertising", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ campaignId, reason, evidenceSummary, evidenceRefs: refs }) });
      const payload = await response.json().catch(() => ({}));
      if (!response.ok) { setMessage(payload.error || "Could not open investigation."); return; }
      setMessage("Investigation opened and audited.");
      setCampaignId(""); setReason(""); setEvidenceSummary(""); setEvidenceRefs("");
      await load();
    } catch { setMessage("Investigation request failed. Verify the records before retrying."); }
    finally { setBusy(""); }
  }

  async function updateInvestigation() {
    if (!caseId) { setMessage("Select an investigation to update."); return; }
    if (caseNote.trim().length < 20) { setMessage("Investigation notes must contain at least 20 characters."); return; }
    setBusy(caseId);
    try {
      const response = await fetch(`/api/super-admin/advertising/investigations/${encodeURIComponent(caseId)}`, { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ status: caseStatus, outcome: caseOutcome, note: caseNote }) });
      const payload = await response.json().catch(() => ({}));
      if (!response.ok) { setMessage(payload.error || "Could not update investigation."); return; }
      setMessage(`Investigation updated to ${payload.status}.`);
      setCaseNote("");
      await load();
    } catch { setMessage("Investigation update failed. Verify its current status before retrying."); }
    finally { setBusy(""); }
  }

  const campaigns = (data?.campaigns || []).filter(item => campaignFilter === "all" || item.status === campaignFilter);
  const investigations = (data?.investigations || []).filter(item => caseFilter === "all" || item.status === caseFilter);
  const counts = data?.metrics.statusCounts || {};
  return <main className="app-page admin-dashboard-orange"><div className="app-shell">
    <Link href="/super-admin" className="back-link"><ArrowLeft size={16}/> Super Admin Dashboard</Link>
    <header className="page-title"><div><span className="section-kicker">SUPER ADMIN / GOVERNANCE</span><h1>Promotions & Advertising Control Centre</h1><p>Manage Business Account advertising campaigns separately from Vendor Promotions. Business Account creation is self-service; campaign review, verified payment and audited lifecycle controls remain enforced.</p></div><span className="account-role"><ShieldAlert size={15}/> MFA protected</span></header>
    {message && <div className="form-message" role="status">{message}</div>}
    <div style={{display:"flex",justifyContent:"flex-end",marginBottom:14}}><button className="button button-soft" onClick={() => void load()} disabled={!!busy}><RefreshCw size={15}/> Refresh records</button></div>
    <BusinessEventsPanel />
    <section style={{display:"grid",gridTemplateColumns:"repeat(auto-fit,minmax(min(100%,190px),1fr))",gap:14,marginBottom:22}}>
      <article className="dashboard-card"><div className="card-heading"><Megaphone/><div><h2>Campaigns</h2><p>Recorded total</p></div></div><strong style={{fontSize:28}}>{data?.metrics.campaignCount ?? "—"}</strong></article>
      <article className="dashboard-card"><div className="card-heading"><Activity/><div><h2>Active</h2><p>Stored status</p></div></div><strong style={{fontSize:28}}>{counts.active ?? 0}</strong></article>
      <article className="dashboard-card"><div className="card-heading"><CircleDollarSign/><div><h2>Paid campaign budgets</h2><p>GHS · recorded paid state only</p></div></div><strong style={{fontSize:24}}>{money(data?.metrics.paidBudgetGhs ?? 0)}</strong></article>
      <article className="dashboard-card"><div className="card-heading"><Building2/><div><h2>Business Accounts</h2><p>Linked advertiser profiles</p></div></div><strong style={{fontSize:28}}>{data?.metrics.businessAccounts?.total ?? "—"}</strong><p style={{marginBottom:0}}>Active profiles: {data?.metrics.businessAccounts?.statusCounts.approved ?? 0} · Legacy pending: {data?.metrics.businessAccounts?.statusCounts.pending ?? 0}</p></article>
      <article className="dashboard-card"><div className="card-heading"><Eye/><div><h2>Campaign performance</h2><p>Consented unique visitors · UTC day</p></div></div><strong style={{fontSize:22}}>{(data?.metrics.performance.impressions ?? 0).toLocaleString()} impressions</strong><p style={{marginBottom:0}}>{(data?.metrics.performance.clicks ?? 0).toLocaleString()} clicks · {data?.metrics.performance.ctr ?? 0}% CTR</p><small>{data?.metrics.performance.conversions === null ? "Conversions not instrumented." : `${data?.metrics.performance.conversions ?? 0} conversions`}</small></article>
    </section>
    <section className="dashboard-card" style={{marginBottom:22}}><div className="card-heading"><Building2/><div><h2>Business Account oversight</h2><p>Recent linked advertising profiles. Account creation is self-service; this queue is for visibility, not account approval.</p></div></div>
      {(data?.businessAccounts?.items || []).length === 0 ? <p>No Business Account records are available.</p> : <div className="advertise-status-list">{(data?.businessAccounts?.items || []).map(item => <article className="advertise-review-item" key={item._id}><div style={{minWidth:0,flex:1}}><b>{item.businessName || "Unnamed Business Account"}</b><p>{item.category || "Category not recorded"} · {item.country || "Country not recorded"}</p><small>Status: {item.status || "legacy status"} · Updated {date(item.updatedAt || item.createdAt)}</small></div><Link className="button button-soft" href="/admin/advertising">Review campaigns</Link></article>)}</div>}
    </section>
    <AdvertisingTemplateControls />
    <section className="dashboard-card" style={{marginBottom:22}}><div className="card-heading"><Activity/><div><h2>Evidence-based reporting</h2><p>Metrics are derived from current campaign records, not estimates.</p></div></div>
      <div style={{display:"flex",gap:10,flexWrap:"wrap",margin:"12px 0"}}>{Object.entries(counts).map(([status,count])=><span key={status} className="account-role">{status}: {count}</span>)}</div>
      <p>{data?.metrics.performance.note || "Validated impression, click and conversion counts are not available."} Billing totals include only records explicitly marked paid with currency GHS; they are not a bank settlement reconciliation.</p>
      {!!data?.metrics.paidCampaignsOtherCurrencyCount && <p role="status">Attention: {data.metrics.paidCampaignsOtherCurrencyCount} paid campaign record(s) use a missing or non-GHS currency and are excluded from the GHS total. Reconcile these records before relying on the report.</p>}
    </section>
    <section className="dashboard-card" style={{marginBottom:22}}>
      <div className="card-heading"><CalendarClock/><div><h2>Featured seasonal promotion calendar</h2><p>Super Admin controls which seasonal promotion is allowed to appear in Featured Products. Scheduled windows must not overlap; vendor-selected seasonal types are suppressed outside their approved window.</p></div></div>
      <div style={{display:"grid",gridTemplateColumns:"repeat(auto-fit,minmax(min(100%,190px),1fr))",gap:12,alignItems:"end",marginTop:14}}>
        <div><label className="field-label" htmlFor="featured-promo-key">Seasonal promotion</label><select id="featured-promo-key" className="form-input" value={calendarKey} onChange={event=>setCalendarKey(event.target.value as SeasonalKey)}>{calendar.options.map(option=><option key={option.key} value={option.key}>{option.label}</option>)}</select></div>
        <div><label className="field-label" htmlFor="featured-promo-start">Starts (your local time)</label><input id="featured-promo-start" className="form-input" type="datetime-local" value={calendarStart} onChange={event=>setCalendarStart(event.target.value)} /></div>
        <div><label className="field-label" htmlFor="featured-promo-end">Ends (your local time)</label><input id="featured-promo-end" className="form-input" type="datetime-local" value={calendarEnd} onChange={event=>setCalendarEnd(event.target.value)} /></div>
        <button type="button" className="button button-soft" onClick={addCalendarEntry} disabled={calendarBusy}><Plus size={15}/> Add schedule</button>
      </div>
      <div style={{display:"grid",gap:10,marginTop:16}}>
        {calendar.schedule.length===0 ? <p>No seasonal promotion windows are scheduled. Seasonal vendor promotions stay hidden until Super Admin schedules an approved season.</p> : calendar.schedule.map((entry,index)=><article key={entry.key+entry.startsAt} className="advertise-review-item"><div style={{minWidth:0,flex:1}}><b>{calendar.options.find(option=>option.key===entry.key)?.label || entry.key}</b><small style={{display:"block"}}>{date(entry.startsAt)} – {date(entry.endsAt)}</small><small style={{display:"block"}}>{Date.parse(entry.startsAt)<=Date.now()&&Date.parse(entry.endsAt)>Date.now() ? "Currently scheduled" : Date.parse(entry.startsAt)>Date.now() ? "Upcoming" : "Past window"}</small></div><button type="button" className="button button-soft" disabled={calendarBusy} aria-label={"Remove "+entry.key+" schedule"} onClick={()=>setCalendar(current=>({...current,schedule:current.schedule.filter((_,i)=>i!==index)}))}><Trash2 size={15}/> Remove</button></article>)}
      </div>
      <div style={{display:"grid",gap:8,marginTop:16}}><label className="field-label" htmlFor="featured-promo-reason">Audit reason (minimum 8 characters)</label><textarea id="featured-promo-reason" className="form-input" rows={2} minLength={8} maxLength={500} value={calendarReason} onChange={event=>setCalendarReason(event.target.value)} placeholder="e.g. Eid campaign window approved for the seasonal calendar" /><div><button type="button" className="button button-primary" onClick={()=>void saveCalendar()} disabled={calendarBusy}>{calendarBusy?"Saving…":"Save promotion calendar"}</button></div></div>
    </section>
    <section className="dashboard-card" style={{marginBottom:22}}>
      <div className="card-heading"><Plus/><div><h2>Create platform campaign</h2><p>Create a Kejetia Market campaign draft. Text-only top carousel campaigns need no image; other placements require an existing secure campaign image in the configured R2 bucket.</p></div></div>
      <form onSubmit={createPlatformCampaign} style={{display:"grid",gridTemplateColumns:"repeat(auto-fit,minmax(min(100%,220px),1fr))",gap:12,marginTop:14}}>
        <div><label className="field-label" htmlFor="platform-campaign-name">Campaign name</label><input id="platform-campaign-name" className="form-input" name="name" required maxLength={120}/></div>
        <div><label className="field-label" htmlFor="platform-campaign-objective">Objective</label><input id="platform-campaign-objective" className="form-input" name="objective" required maxLength={80} defaultValue="Platform promotion"/></div>
        <div><label className="field-label" htmlFor="platform-campaign-placement">Placement</label><select id="platform-campaign-placement" className="form-input" name="placement" defaultValue="top_strip">{[["top_strip","Top media carousel"],["homepage_spotlight","Homepage Spotlight"],["sponsored_search","Sponsored Search"],["sponsored_product","Sponsored Product"],["category_feature","Category Feature"],["brand_store","Brand Store Spotlight"],["festival_takeover","Festival Takeover"],["deals_coupon","Deals & Coupons"],["wholesale_spotlight","Wholesale Spotlight"]].map(([value,label])=><option key={value} value={value}>{label}</option>)}</select></div>
        <div><label className="field-label" htmlFor="platform-campaign-budget">Listed price (GHS)</label><input id="platform-campaign-budget" className="form-input" type="number" name="budget" min="0" step="0.01" defaultValue="0" required/></div>
        <div><label className="field-label" htmlFor="platform-campaign-start">Start</label><input id="platform-campaign-start" className="form-input" type="datetime-local" name="startAt" required/></div>
        <div><label className="field-label" htmlFor="platform-campaign-end">End</label><input id="platform-campaign-end" className="form-input" type="datetime-local" name="endAt" required/></div>
        <div style={{gridColumn:"1 / -1"}}><label className="field-label" htmlFor="platform-campaign-text">Carousel text (required for top carousel)</label><input id="platform-campaign-text" className="form-input" name="creativeText" maxLength={180} placeholder="Short promotion headline"/></div>
        <div style={{gridColumn:"1 / -1"}}><label className="field-label" htmlFor="platform-campaign-image">Secure campaign image URL (required for image placements)</label><input id="platform-campaign-image" className="form-input" name="creativeUrl" type="url" placeholder="https://your-configured-r2-domain/.../campaigns/..."/></div>
        <div><label className="field-label" htmlFor="platform-campaign-cta">Action for shoppers</label><select id="platform-campaign-cta" className="form-input" name="ctaType" defaultValue="website">{Object.entries(ctaLabels).map(([value,label])=><option key={value} value={value}>{label}</option>)}</select></div>
        <div style={{gridColumn:"span 2"}}><label className="field-label" htmlFor="platform-campaign-cta-target">Action details</label><input id="platform-campaign-cta-target" className="form-input" name="ctaTarget" maxLength={1000} placeholder="https://… , 0241234567, or a live listing ID for Message"/><small>Website link (optional), Ghana phone or WhatsApp number, or the ID of a live listing for Message.</small></div>
        <div style={{gridColumn:"1 / -1"}}><button className="button button-primary" type="submit" disabled={createBusy}>{createBusy?"Creating draft…":"Create campaign draft"}</button></div>
      </form>
    </section>
    <section className="dashboard-card" style={{marginBottom:22}}><div className="card-heading"><Megaphone/><div><h2>Campaign lifecycle</h2><p>Approval does not imply payment or delivery. Every lifecycle change requires a reason and creates an audit record. When an advertiser has paid but Paystack did not confirm it, review the evidence in their report and use “Confirm payment from evidence”; use “Publish free” only for promotions Kejetia Market chooses not to charge for.</p></div></div>
      <label className="field-label" htmlFor="campaign-status-filter">Filter by status</label><select id="campaign-status-filter" className="form-input" value={campaignFilter} onChange={e=>setCampaignFilter(e.target.value)} style={{maxWidth:260,marginBottom:14}}><option value="all">All statuses</option>{["pending_review","approved","scheduled","active","paused","ended","rejected"].map(s=><option key={s} value={s}>{s}</option>)}</select>
      <p>Showing page {data?.pagination.campaigns.page ?? 1} of {data?.pagination.campaigns.totalPages ?? 1} · {data?.pagination.campaigns.total ?? 0} campaigns total (25 per page).</p>
      {campaigns.length===0 ? <p>No campaign records match this filter.</p> : <div className="advertise-status-list">{campaigns.map(item=><article className="advertise-review-item" key={item._id}><div style={{minWidth:0,flex:1}}><b>{item.name || "Unnamed campaign"}</b><p>{item.businessName || "Business not recorded"} · {item.placement || "Placement not recorded"}</p><small>Status: {item.status} · Billing: {item.billingStatus || "unknown"} · {typeof item.budget === "number" ? (typeof item.currency === "string" && /^[A-Z]{3}$/.test(item.currency) ? money(item.budget, item.currency) : `Currency unknown · ${item.budget.toFixed(2)}`) : "Price not set"}</small><small style={{display:"block"}}>{date(item.startAt)} – {date(item.endAt)}</small><small style={{display:"block"}}>Action: {ctaLabels[item.ctaType || "website"] || "Website"}{item.ctaTarget || item.destinationUrl ? ` · ${item.ctaTarget || item.destinationUrl}` : " · none set"}</small>{item.billingStatus==="payment_pending"&&<small style={{display:"block",fontWeight:700}}>Payment started{item.payment?.reference ? ` · reference ${item.payment.reference}` : ""} · not confirmed by Paystack</small>}{item.payment?.manualVerification?.evidenceReference&&<small style={{display:"block",fontWeight:700}}>Payment confirmed by Super Admin from evidence {item.payment.manualVerification.evidenceReference}</small>}{item.reviewNote&&<small style={{display:"block"}}>Review note: {item.reviewNote}</small>}{item.billingStatus==="admin_comped"&&<small style={{display:"block",fontWeight:700}}>Super Admin fee waiver · published free</small>}</div><div className="advertise-review-actions"><button className="button button-soft" disabled={!!busy} onClick={()=>void campaignAdminAction(item,"edit")}>Edit</button>{!["ended","rejected"].includes(item.status)&&<button className="button button-soft" disabled={!!busy} onClick={()=>void campaignAdminAction(item,"approve")}>Approve</button>}{!["ended","rejected"].includes(item.status)&&<button className="button button-soft" disabled={!!busy} onClick={()=>void campaignAdminAction(item,"reject")}>Reject</button>}{item.billingStatus!=="admin_comped"&&!["paid","payment_pending"].includes(String(item.billingStatus))&&!["ended"].includes(item.status)&&<button className="button button-primary" disabled={!!busy} onClick={()=>void campaignAdminAction(item,"publish_free")}>Publish free</button>}{item.status==="approved"&&item.billingStatus==="payment_pending"&&<button className="button button-primary" disabled={!!busy} onClick={()=>void campaignAdminAction(item,"confirm_manual_payment")}>Confirm payment from evidence</button>}{["approved","active"].includes(item.status)&&<button className="button button-soft" disabled={!!busy} onClick={()=>void lifecycle(item,"pause")}><Pause size={15}/> Pause</button>}{item.status==="paused"&&<button className="button button-primary" disabled={!!busy} onClick={()=>void lifecycle(item,"resume")}><Play size={15}/> Resume</button>}{!["ended","rejected"].includes(item.status)&&<button className="button button-soft" disabled={!!busy} onClick={()=>void lifecycle(item,"end")}><Square size={15}/> End</button>}</div></article>)}</div>}
      <div style={{display:"flex",gap:8,marginTop:12}}><button className="button button-soft" disabled={!!busy||campaignPage<=1} onClick={()=>setCampaignPage(value=>Math.max(1,value-1))}>Previous campaigns</button><button className="button button-soft" disabled={!!busy||campaignPage>=(data?.pagination.campaigns.totalPages??1)} onClick={()=>setCampaignPage(value=>value+1)}>Next campaigns</button></div>
    </section>
    <section className="dashboard-card" style={{marginBottom:22}}><div className="card-heading"><AlertTriangle/><div><h2>Open an evidence-based investigation</h2><p>Use a specific campaign, a factual summary, and at least one internal evidence reference. Allegations are not treated as findings.</p></div></div>
      <form onSubmit={openInvestigation} style={{display:"grid",gap:12}}>
        <label className="field-label" htmlFor="investigation-campaign">Campaign</label><select id="investigation-campaign" className="form-input" value={campaignId} onChange={e=>setCampaignId(e.target.value)} required><option value="">Select a campaign</option>{(data?.campaigns||[]).map(item=><option key={item._id} value={item._id}>{item.name || "Unnamed campaign"} · {item.businessName || "Business unknown"}</option>)}</select>
        <label className="field-label" htmlFor="investigation-reason">Concern / reason</label><input id="investigation-reason" className="form-input" value={reason} onChange={e=>setReason(e.target.value)} maxLength={120} minLength={5} required placeholder="e.g. Suspected invalid traffic"/>
        <label className="field-label" htmlFor="investigation-summary">Evidence summary (minimum 20 characters)</label><textarea id="investigation-summary" className="form-input" rows={3} minLength={20} maxLength={2000} value={evidenceSummary} onChange={e=>setEvidenceSummary(e.target.value)} required placeholder="Describe the specific observed facts; distinguish evidence from inference."/>
        <label className="field-label" htmlFor="investigation-refs">Evidence references (one per line)</label><textarea id="investigation-refs" className="form-input" rows={3} value={evidenceRefs} onChange={e=>setEvidenceRefs(e.target.value)} required placeholder="Internal log ID, payment reference, support case, or report reference"/>
        <div><button className="button button-primary" type="submit" disabled={!!busy||!campaignId}><AlertTriangle size={15}/> Open investigation</button></div>
      </form>
    </section>
    <section className="dashboard-card"><div className="card-heading"><BadgeCheck/><div><h2>Fraud investigation queue</h2><p>Record review status and outcome with an audit trail.</p></div></div>
      <label className="field-label" htmlFor="case-filter">Filter investigations</label><select id="case-filter" className="form-input" value={caseFilter} onChange={e=>setCaseFilter(e.target.value)} style={{maxWidth:260,marginBottom:14}}><option value="all">All cases</option>{["open","reviewing","resolved","closed"].map(s=><option key={s} value={s}>{s}</option>)}</select>
      <p>Showing page {data?.pagination.investigations.page ?? 1} of {data?.pagination.investigations.totalPages ?? 1} · {data?.pagination.investigations.total ?? 0} investigations total (25 per page).</p>
      {investigations.length===0?<p>No investigations match this filter.</p>:<div className="advertise-status-list">{investigations.map(item=><article className="advertise-review-item" key={item._id}><div style={{minWidth:0,flex:1}}><b>{item.campaignName || "Campaign investigation"}</b><p>{item.reason} · {item.status}</p><small>{item.evidenceSummary}</small><small style={{display:"block"}}>Evidence references: {item.evidenceRefs?.length || 0} · Opened {date(item.openedAt)}</small>{item.outcome&&<small style={{display:"block"}}>Outcome: {item.outcome}</small>}</div><div className="advertise-review-actions"><button className="button button-soft" disabled={!!busy||["resolved","closed"].includes(item.status)} onClick={()=>{setCaseId(item._id);setCaseStatus("reviewing");setCaseOutcome("inconclusive");setCaseNote("");window.scrollTo({top:document.body.scrollHeight,behavior:"smooth"});}}>Review</button></div></article>)}</div>}
      <div style={{display:"flex",gap:8,marginTop:12}}><button className="button button-soft" disabled={!!busy||investigationPage<=1} onClick={()=>setInvestigationPage(value=>Math.max(1,value-1))}>Previous investigations</button><button className="button button-soft" disabled={!!busy||investigationPage>=(data?.pagination.investigations.totalPages??1)} onClick={()=>setInvestigationPage(value=>value+1)}>Next investigations</button></div>
      {caseId&&<div style={{display:"grid",gap:12,marginTop:18,paddingTop:18,borderTop:"1px solid var(--border,#ddd)"}}><h3>Update investigation</h3><p>Selected case: {caseId}</p><label className="field-label" htmlFor="case-status">New status</label><select id="case-status" className="form-input" value={caseStatus} onChange={e=>setCaseStatus(e.target.value)}><option value="reviewing">Reviewing</option><option value="resolved">Resolved</option><option value="closed">Closed</option></select>{caseStatus==="resolved"&&<><label className="field-label" htmlFor="case-outcome">Outcome</label><select id="case-outcome" className="form-input" value={caseOutcome} onChange={e=>setCaseOutcome(e.target.value)}><option value="substantiated">Substantiated</option><option value="not_substantiated">Not substantiated</option><option value="inconclusive">Inconclusive</option><option value="referred">Referred</option></select></>}<label className="field-label" htmlFor="case-note">Review note (minimum 20 characters)</label><textarea id="case-note" className="form-input" rows={3} minLength={20} value={caseNote} onChange={e=>setCaseNote(e.target.value)} required/><div style={{display:"flex",gap:8,flexWrap:"wrap"}}><button className="button button-primary" disabled={!!busy} onClick={()=>void updateInvestigation()}>Save audited outcome</button><button className="button button-soft" onClick={()=>setCaseId("")}>Cancel</button></div></div>}
    </section>
    <p style={{marginTop:18,fontSize:13,opacity:.8}}><TriangleAlert size={14} style={{display:"inline",verticalAlign:"text-bottom"}}/> No automated fraud verdicts are generated. Investigations must be based on recorded evidence and human review. Performance event counts remain unavailable until validated event tracking is implemented.</p>
  </div></main>;
}
