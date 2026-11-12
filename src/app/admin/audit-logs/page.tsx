"use client";

import AdminWorkspaceBrand from "@/components/AdminWorkspaceBrand";
import Link from "next/link";
import { useEffect, useState } from "react";
import { ArrowLeft, ChevronLeft, ChevronRight, Download, RefreshCw, Search, ShieldCheck } from "lucide-react";

type AuditEntry = { id:string; actorId:string; actorType:string; action:string; targetType:string; targetId:string; reason:string; previousStatus:string|null; nextStatus:string|null; permissions:string[]; createdAt:string|null };
type Payload = { items:AuditEntry[]; actions:string[]; pagination:{page:number;pageSize:number;totalItems:number;totalPages:number} };

export default function AdminAuditLogsPage(){
  const [data,setData]=useState<Payload|null>(null);
  const [message,setMessage]=useState("Loading audit records…");
  const [query,setQuery]=useState("");
  const [action,setAction]=useState("");
  const [from,setFrom]=useState("");
  const [to,setTo]=useState("");
  const [actorId,setActorId]=useState("");
  const [targetType,setTargetType]=useState("");
  const [page,setPage]=useState(1);
  const [refreshKey,setRefreshKey]=useState(0);
  useEffect(()=>{
    let cancelled=false;
    const params=new URLSearchParams({page:String(page),pageSize:"25"});
    if(query.trim())params.set("q",query.trim());
    if(action)params.set("action",action);
    if(from)params.set("from",from);
    if(to)params.set("to",to);
    if(actorId.trim())params.set("actorId",actorId.trim());
    if(targetType.trim())params.set("targetType",targetType.trim());
    setMessage("Loading audit records…");
    fetch("/api/admin/audit-logs?"+params.toString(),{cache:"no-store"})
      .then(async response=>{const payload=await response.json();if(!response.ok)throw new Error(payload.error||"Unable to load audit records.");if(!cancelled){setData(payload);setMessage("");}})
      .catch(error=>{if(!cancelled){setData(null);setMessage(error instanceof Error?error.message:"Unable to load audit records.");}});
    return()=>{cancelled=true;};
  },[query,action,from,to,actorId,targetType,page,refreshKey]);

  const totalPages=data?.pagination.totalPages??0;
  const firstRecord=data&&data.pagination.totalItems>0?(data.pagination.page-1)*data.pagination.pageSize+1:0;
  const lastRecord=data?Math.min(data.pagination.page*data.pagination.pageSize,data.pagination.totalItems):0;
  const exportAuditCsv=()=>{
    const params=new URLSearchParams({format:"csv"});
    if(query.trim())params.set("q",query.trim());
    if(action)params.set("action",action);
    if(from)params.set("from",from);
    if(to)params.set("to",to);
    if(actorId.trim())params.set("actorId",actorId.trim());
    if(targetType.trim())params.set("targetType",targetType.trim());
    window.location.assign("/api/admin/audit-logs?"+params.toString());
  };

  return <main className="app-page"><div className="app-shell">
    <AdminWorkspaceBrand/><Link href="/super-admin" className="back-link"><ArrowLeft size={16}/> Super Admin dashboard</Link>
    <div className="page-title"><div><span className="section-kicker">SUPER ADMIN / SECURITY</span><h1>Audit & security</h1><p>Review recorded privileged actions and moderation decisions. This viewer is read-only; sensitive values are intentionally excluded.</p></div><span className="account-role"><ShieldCheck size={15}/> Recent MFA required</span></div>
    <div className="dashboard-card" style={{marginBottom:18}}><div style={{display:"grid",gridTemplateColumns:"repeat(auto-fit,minmax(min(100%,220px),1fr))",gap:12,alignItems:"end"}}><label style={{display:"flex",gap:8,alignItems:"center",minWidth:0}}><Search size={16}/><input aria-label="Search audit log" name="audit-search" value={query} onChange={e=>{setPage(1);setQuery(e.target.value);}} placeholder="Search action, target or reason" maxLength={100}/></label><label style={{display:"grid",gap:5}}><span>Action</span><select aria-label="Filter audit action" name="audit-action" value={action} onChange={e=>{setPage(1);setAction(e.target.value);}}><option value="">All actions</option>{(data?.actions||[]).map(value=><option key={value} value={value}>{value.replaceAll("_"," ")}</option>)}</select></label><label style={{display:"grid",gap:5}}><span>From date</span><input aria-label="Audit start date" name="audit-from" type="date" value={from} onChange={e=>{setPage(1);setFrom(e.target.value);}}/></label><label style={{display:"grid",gap:5}}><span>To date</span><input aria-label="Audit end date" name="audit-to" type="date" value={to} onChange={e=>{setPage(1);setTo(e.target.value);}}/></label><label style={{display:"grid",gap:5}}><span>Actor ID</span><input aria-label="Filter by actor ID" name="audit-actor-id" value={actorId} onChange={e=>{setPage(1);setActorId(e.target.value);}} maxLength={100} placeholder="Exact record ID"/></label><label style={{display:"grid",gap:5}}><span>Target type</span><input aria-label="Filter by target type" name="audit-target-type" value={targetType} onChange={e=>{setPage(1);setTargetType(e.target.value);}} maxLength={80} placeholder="Exact target type"/></label><div style={{display:"flex",gap:8,flexWrap:"wrap"}}><button type="button" onClick={()=>setRefreshKey(v=>v+1)} disabled={message==="Loading audit records…"}><RefreshCw size={15}/> Refresh</button><button type="button" onClick={exportAuditCsv}><Download size={15}/> Export filtered CSV</button></div></div></div>
    {message&&<div className="form-message" role="status">{message}</div>}
    {data&&<div className="metric-grid" style={{marginBottom:18}}><div className="metric-card"><span>Matching records</span><strong>{data.pagination.totalItems}</strong></div><div className="metric-card"><span>Action types</span><strong>{data.actions.length}</strong></div><div className="metric-card"><span>Showing</span><strong>{firstRecord}–{lastRecord}</strong></div></div>}
    {data&&<div className="dashboard-card" style={{overflowX:"auto"}}><table style={{width:"100%",borderCollapse:"collapse",minWidth:900}}><thead><tr>{["Timestamp","Actor","Action","Target","Change / reason"].map(label=><th scope="col" key={label} style={{textAlign:"left",padding:10}}>{label}</th>)}</tr></thead><tbody>{data.items.map(entry=><tr key={entry.id} style={{borderTop:"1px solid var(--border,#ddd)"}}><td style={{padding:10,whiteSpace:"nowrap"}}>{entry.createdAt?new Date(entry.createdAt).toLocaleString():"—"}</td><td style={{padding:10}}><code>{entry.actorId.slice(-10)}</code><small style={{display:"block"}}>{entry.actorType}</small></td><td style={{padding:10}}>{entry.action.replaceAll("_"," ")}</td><td style={{padding:10}}>{entry.targetType} <code>{entry.targetId.slice(-10)}</code></td><td style={{padding:10}}>{entry.reason||([entry.previousStatus,entry.nextStatus].filter(Boolean).join(" → "))||entry.permissions.join(", ")||"—"}</td></tr>)}</tbody></table>{data.items.length===0&&<p>No audit records match this filter. New records appear when audited administrative actions occur.</p>}
      <div style={{display:"flex",justifyContent:"space-between",alignItems:"center",gap:12,flexWrap:"wrap",paddingTop:16}}><span aria-live="polite">Page {data.pagination.page} of {Math.max(totalPages,1)}</span><div style={{display:"flex",gap:8}}><button type="button" onClick={()=>setPage(value=>Math.max(1,value-1))} disabled={page<=1||message==="Loading audit records…"}><ChevronLeft size={16}/> Previous</button><button type="button" onClick={()=>setPage(value=>Math.min(totalPages,value+1))} disabled={page>=totalPages||message==="Loading audit records…"}>Next <ChevronRight size={16}/></button></div></div>
    </div>}
  </div></main>;
}
