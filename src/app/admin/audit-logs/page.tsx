"use client";

import AdminWorkspaceBrand from "@/components/AdminWorkspaceBrand";
import Link from "next/link";
import { useEffect, useState } from "react";
import { ArrowLeft, RefreshCw, Search, ShieldCheck } from "lucide-react";

type AuditEntry = { id:string; actorId:string; actorType:string; action:string; targetType:string; targetId:string; reason:string; previousStatus:string|null; nextStatus:string|null; permissions:string[]; createdAt:string|null };
type Payload = { items:AuditEntry[]; actions:string[]; pagination:{totalItems:number;totalPages:number} };

export default function AdminAuditLogsPage(){
  const [data,setData]=useState<Payload|null>(null);
  const [message,setMessage]=useState("Loading audit records…");
  const [query,setQuery]=useState("");
  const [action,setAction]=useState("");
  const [refreshKey,setRefreshKey]=useState(0);
  useEffect(()=>{let cancelled=false;const params=new URLSearchParams({page:"1",pageSize:"100"});if(query.trim())params.set("q",query.trim());if(action)params.set("action",action);fetch("/api/admin/audit-logs?"+params.toString(),{cache:"no-store"}).then(async response=>{const payload=await response.json();if(!response.ok)throw new Error(payload.error||"Unable to load audit records.");if(!cancelled){setData(payload);setMessage("");}}).catch(error=>{if(!cancelled){setData(null);setMessage(error instanceof Error?error.message:"Unable to load audit records.");}});return()=>{cancelled=true;};},[query,action,refreshKey]);
  return <main className="app-page"><div className="app-shell">
    <AdminWorkspaceBrand/><Link href="/super-admin" className="back-link"><ArrowLeft size={16}/> Super Admin dashboard</Link>
    <div className="page-title"><div><span className="section-kicker">SUPER ADMIN / SECURITY</span><h1>Audit & security</h1><p>Review recorded privileged actions and moderation decisions. This viewer is read-only; sensitive values are intentionally excluded.</p></div><span className="account-role"><ShieldCheck size={15}/> Recent MFA required</span></div>
    <div className="dashboard-card" style={{marginBottom:18}}><div style={{display:"flex",gap:10,flexWrap:"wrap",alignItems:"center"}}><label style={{display:"flex",gap:8,alignItems:"center",flex:1,minWidth:220}}><Search size={16}/><input aria-label="Search audit log" name="audit-search" value={query} onChange={e=>setQuery(e.target.value)} placeholder="Search action, target or reason"/></label><select aria-label="Filter audit action" name="audit-action" value={action} onChange={e=>setAction(e.target.value)}><option value="">All actions</option>{(data?.actions||[]).map(value=><option key={value} value={value}>{value.replaceAll("_"," ")}</option>)}</select><button type="button" onClick={()=>setRefreshKey(v=>v+1)}><RefreshCw size={15}/> Refresh</button></div></div>
    {message&&<div className="form-message" role="status">{message}{message.toLowerCase().includes("recent mfa") && <> <Link href="/super-admin/step-up">Verify again</Link></>}</div>}
    {data&&<div className="metric-grid" style={{marginBottom:18}}><div className="metric-card"><span>Matching records</span><strong>{data.pagination.totalItems}</strong></div><div className="metric-card"><span>Action types</span><strong>{data.actions.length}</strong></div></div>}
    {data&&<div className="dashboard-card" style={{overflowX:"auto"}}><table style={{width:"100%",borderCollapse:"collapse",minWidth:900}}><thead><tr>{["Timestamp","Actor","Action","Target","Change / reason"].map(label=><th scope="col" key={label} style={{textAlign:"left",padding:10}}>{label}</th>)}</tr></thead><tbody>{data.items.map(entry=><tr key={entry.id} style={{borderTop:"1px solid var(--border,#ddd)"}}><td style={{padding:10}}>{entry.createdAt?new Date(entry.createdAt).toLocaleString():"—"}</td><td style={{padding:10}}><code>{entry.actorId.slice(-10)}</code><small style={{display:"block"}}>{entry.actorType}</small></td><td style={{padding:10}}>{entry.action.replaceAll("_"," ")}</td><td style={{padding:10}}>{entry.targetType} <code>{entry.targetId.slice(-10)}</code></td><td style={{padding:10}}>{entry.reason||([entry.previousStatus,entry.nextStatus].filter(Boolean).join(" → "))||entry.permissions.join(", ")||"—"}</td></tr>)}</tbody></table>{data.items.length===0&&<p>No audit records match this filter. New records appear when audited administrative actions occur.</p>}</div>}
  </div></main>;
}
