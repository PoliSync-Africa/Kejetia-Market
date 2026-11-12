"use client";

import AdminWorkspaceBrand from "@/components/AdminWorkspaceBrand";
import Link from "next/link";
import { useEffect, useState } from "react";
import { ArrowLeft, RefreshCw, ShieldCheck, Settings } from "lucide-react";

type Payload={settings:{platformFeePercent:number;currency:string;defaultLowStockThreshold:number;sellerListingRequiresApproval:boolean;taxCollectionEnabled:boolean;writableConfigurationAvailable:boolean};operationalCounts:{activeProducts:number;pendingSellerApplications:number};notice:string};
export default function AdminSettingsPage(){
 const [data,setData]=useState<Payload|null>(null);const [message,setMessage]=useState("Loading platform settings…");const [refreshKey,setRefreshKey]=useState(0);
 useEffect(()=>{let cancelled=false;fetch("/api/admin/settings",{cache:"no-store"}).then(async response=>{const payload=await response.json();if(!response.ok)throw new Error(payload.error||"Unable to load platform settings.");if(!cancelled){setData(payload);setMessage("");}}).catch(error=>{if(!cancelled)setMessage(error instanceof Error?error.message:"Unable to load platform settings.");});return()=>{cancelled=true;};},[refreshKey]);
 return <main className="app-page"><div className="app-shell"><AdminWorkspaceBrand/><Link href="/super-admin" className="back-link"><ArrowLeft size={16}/> Super Admin dashboard</Link>
 <div className="page-title"><div><span className="section-kicker">SUPER ADMIN / GOVERNANCE</span><h1>Platform settings</h1><p>Review current marketplace policy and operational configuration. Values are displayed from the enforced policy or validated database settings; this first version does not permit edits.</p></div><span className="account-role"><ShieldCheck size={15}/> Recent MFA required</span></div>
 <div className="dashboard-card" style={{marginBottom:18}}><div style={{display:"flex",justifyContent:"space-between",gap:12,alignItems:"center"}}><div className="card-heading"><Settings/><div><h2>Current enforced policies</h2><p>Read-only until all dependent workflows support atomic configuration updates.</p></div></div><button type="button" onClick={()=>setRefreshKey(v=>v+1)}><RefreshCw size={15}/> Refresh</button></div></div>
 {message&&<div className="form-message" role="status">{message}</div>}
 {data&&<><div className="metric-grid" style={{marginBottom:18}}><div className="metric-card"><span>Platform fee</span><strong>{data.settings.platformFeePercent}%</strong><small>Per successful purchase</small></div><div className="metric-card"><span>Currency</span><strong>{data.settings.currency}</strong><small>Marketplace checkout</small></div><div className="metric-card"><span>Default low-stock threshold</span><strong>{data.settings.defaultLowStockThreshold}</strong><small>Units per listing</small></div><div className="metric-card"><span>Active listings</span><strong>{data.operationalCounts.activeProducts}</strong><small>Current catalogue</small></div></div>
 <div className="dashboard-card"><h2>Policy switches</h2><ul><li>Seller listing approval: <strong>{data.settings.sellerListingRequiresApproval?"Required":"Not required"}</strong></li><li>Tax collection: <strong>{data.settings.taxCollectionEnabled?"Enabled":"Disabled"}</strong></li><li>Pending seller applications: <strong>{data.operationalCounts.pendingSellerApplications}</strong></li></ul><div className="form-message" role="note">{data.notice}</div></div></>}
 </div></main>;
}
