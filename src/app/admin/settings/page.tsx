"use client";

import AdminWorkspaceBrand from "@/components/AdminWorkspaceBrand";
import Link from "next/link";
import { FormEvent, useEffect, useState } from "react";
import { ArrowLeft, RefreshCw, ShieldCheck, Settings } from "lucide-react";

type Payload={settings:{platformFeePercent:number;currency:string;defaultLowStockThreshold:number;sellerListingRequiresApproval:boolean;taxCollectionEnabled:boolean;writableConfigurationAvailable:boolean;editableSettings?:string[]};operationalCounts:{activeProducts:number;pendingSellerApplications:number};notice:string;accessLevel?:"super-admin"|"staff"};
export default function AdminSettingsPage(){
 const [data,setData]=useState<Payload|null>(null);
 const [message,setMessage]=useState("Loading platform settings…");
 const [refreshKey,setRefreshKey]=useState(0);
 const [threshold,setThreshold]=useState("20");
 const [reason,setReason]=useState("");
 const [busy,setBusy]=useState(false);
 useEffect(()=>{let cancelled=false;fetch("/api/admin/settings",{cache:"no-store"}).then(async response=>{const payload=await response.json();if(!response.ok)throw new Error(payload.error||"Unable to load platform settings.");if(!cancelled){setData(payload);setThreshold(String(payload.settings.defaultLowStockThreshold));setMessage("");}}).catch(error=>{if(!cancelled)setMessage(error instanceof Error?error.message:"Unable to load platform settings.");});return()=>{cancelled=true;};},[refreshKey]);
 async function save(event:FormEvent){
  event.preventDefault();
  const value=Number(threshold);
  if(!Number.isSafeInteger(value)||value<0||value>100000){setMessage("Enter a whole-number threshold from 0 to 100,000.");return;}
  if(reason.trim().length<8){setMessage("Enter a reason of at least 8 characters.");return;}
  setBusy(true);setMessage("");
  try{
   const response=await fetch("/api/admin/settings",{method:"PATCH",headers:{"Content-Type":"application/json"},body:JSON.stringify({defaultLowStockThreshold:value,reason})});
   const payload=await response.json();
   if(!response.ok)throw new Error(payload.error||"Unable to save the setting.");
   setReason("");setMessage("Low-stock threshold updated and recorded in the audit log.");setRefreshKey(v=>v+1);
  }catch(error){setMessage(error instanceof Error?error.message:"Unable to save the setting.");}
  finally{setBusy(false);}
 }
 return <main className="app-page"><div className="app-shell"><AdminWorkspaceBrand/><Link href="/super-admin" className="back-link"><ArrowLeft size={16}/> Super Admin dashboard</Link>
 <div className="page-title"><div><span className="section-kicker">SUPER ADMIN / GOVERNANCE</span><h1>Platform settings</h1><p>Manage the supported operational setting and review policies that remain locked until their dependent workflows can be updated safely.</p></div><span className="account-role"><ShieldCheck size={15}/> Recent MFA required</span></div>
 <div className="dashboard-card" style={{marginBottom:18}}><div style={{display:"flex",justifyContent:"space-between",gap:12,alignItems:"center"}}><div className="card-heading"><Settings/><div><h2>Operational configuration</h2><p>Changes require recent MFA, a valid value and a reason; updates are written to the audit log.</p></div></div><button type="button" onClick={()=>setRefreshKey(v=>v+1)} disabled={busy}><RefreshCw size={15}/> Refresh</button></div></div>
 {message&&<div className="form-message" role="status">{message}{message.toLowerCase().includes("recent mfa") && <> <Link href="/super-admin/step-up">Verify again</Link></>}</div>}
 {data&&<><div className="metric-grid" style={{marginBottom:18}}><div className="metric-card"><span>Platform fee</span><strong>{data.settings.platformFeePercent}%</strong><small>Per successful purchase · locked</small></div><div className="metric-card"><span>Currency</span><strong>{data.settings.currency}</strong><small>Marketplace checkout · locked</small></div><div className="metric-card"><span>Active listings</span><strong>{data.operationalCounts.activeProducts}</strong><small>Current catalogue</small></div><div className="metric-card"><span>Pending seller applications</span><strong>{data.operationalCounts.pendingSellerApplications}</strong><small>Awaiting review</small></div></div>
 {data.accessLevel==="staff" ? <div className="dashboard-card" style={{marginBottom:18}}><h2>Default low-stock threshold</h2><p>Current default: <strong>{data.settings.defaultLowStockThreshold}</strong> units. Ask the Super Admin to change this value.</p></div> : <div className="dashboard-card" style={{marginBottom:18}}><h2>Default low-stock threshold</h2><p>Used when a new seller listing is created. Existing listings retain their individual threshold.</p><form className="form-stack" onSubmit={save}><label htmlFor="default-low-stock-threshold">Units remaining</label><input id="default-low-stock-threshold" name="defaultLowStockThreshold" type="number" min="0" max="100000" step="1" required value={threshold} onChange={e=>setThreshold(e.target.value)}/><label htmlFor="setting-change-reason">Reason for change</label><textarea id="setting-change-reason" name="reason" minLength={8} maxLength={300} required value={reason} onChange={e=>setReason(e.target.value)} placeholder="Explain why the marketplace default should change."/><button type="submit" disabled={busy}>{busy?"Saving…":"Save setting"}</button></form></div>}
 <div className="dashboard-card"><h2>Locked policy settings</h2><ul><li>Seller listing approval: <strong>{data.settings.sellerListingRequiresApproval?"Required":"Not required"}</strong></li><li>Tax collection: <strong>{data.settings.taxCollectionEnabled?"Enabled":"Disabled"}</strong></li><li>Platform fee: <strong>{data.settings.platformFeePercent}%</strong></li></ul><div className="form-message" role="note">{data.notice}</div></div></>}
 </div></main>;
}
