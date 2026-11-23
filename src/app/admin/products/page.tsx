"use client";

import AdminWorkspaceBrand from "@/components/AdminWorkspaceBrand";
import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { ArrowLeft, RefreshCw, Search, ShieldCheck } from "lucide-react";

type Product = { id: string; name: string; sku: string; category: string; price: number | null; currency: string; stock: number; lowStockThreshold: number; status: string; sellerName: string; storeName: string; updatedAt: string | null; image: string };
type Payload = { items: Product[]; counts: Record<string, number>; pagination: { totalItems: number; totalPages: number } };

export default function AdminProductsPage() {
  const [data,setData] = useState<Payload|null>(null);
  const [message,setMessage] = useState("Loading product inventory…");
  const [status,setStatus] = useState("all");
  const [query,setQuery] = useState("");
  const [refreshKey,setRefreshKey] = useState(0);
  const [busyId,setBusyId] = useState("");
  const load = useCallback(async () => {
    const params = new URLSearchParams({ page:"1", pageSize:"100", status });
    if (query.trim()) params.set("q",query.trim());
    const response = await fetch("/api/admin/products?"+params.toString(),{cache:"no-store"});
    const payload = await response.json();
    if (!response.ok) throw new Error(payload.error||"Unable to load products.");
    setData(payload); setMessage("");
  }, [status, query]);
  useEffect(()=>{ let cancelled=false; load().catch(error=>{if(!cancelled){setData(null);setMessage(error instanceof Error?error.message:"Unable to load products.");}}); return ()=>{cancelled=true;}; },[load,refreshKey]);
  async function moderate(product:Product,nextStatus:"active"|"suspended"|"removed") {
    const reason=window.prompt(nextStatus==="active"?(product.status==="pending_review"?"Explain the listing approval decision (minimum 8 characters):":"Explain why this listing is being restored (minimum 8 characters):"):nextStatus==="removed"?"Explain why this listing is rejected (minimum 8 characters):":"Explain why this listing should be suspended (minimum 8 characters):");
    if(reason===null)return;
    if(reason.trim().length<8){setMessage("A clear moderation reason of at least 8 characters is required.");return;}
    setBusyId(product.id);setMessage("");
    try {
      const response=await fetch("/api/admin/products",{method:"PATCH",headers:{"Content-Type":"application/json"},body:JSON.stringify({id:product.id,status:nextStatus,reason})});
      const payload=await response.json();
      if(!response.ok)throw new Error(payload.error||"Moderation action failed.");
      setMessage(nextStatus==="active"&&product.status==="pending_review"?"Listing approved and published; moderation action recorded.":nextStatus==="removed"?"Listing rejected and removed from public listings; moderation action recorded.":nextStatus==="suspended"?"Listing suspended and action recorded in the audit log.":"Listing restored and action recorded in the audit log.");
      await load();
    } catch(error){setMessage(error instanceof Error?error.message:"Moderation action failed.");}
    finally{setBusyId("");}
  }
  const money=(value:number|null)=>value===null?"—":new Intl.NumberFormat("en-GH",{style:"currency",currency:"GHS"}).format(value);
  return <main className="app-page"><div className="app-shell">
    <AdminWorkspaceBrand/><Link href="/super-admin" className="back-link"><ArrowLeft size={16}/> Super Admin dashboard</Link>
    <div className="page-title"><div><span className="section-kicker">SUPER ADMIN / CATALOGUE</span><h1>Products & inventory</h1><p>Every new listing is held for review before publication, including listings linked to paid promotions. Approve or reject pending listings here. Every moderation action requires recent MFA and a reason.</p></div><span className="account-role"><ShieldCheck size={15}/> Recent MFA required</span></div>
    <div className="dashboard-card" style={{marginBottom:18}}><div style={{display:"flex",gap:10,flexWrap:"wrap",alignItems:"center"}}>
      <label style={{display:"flex",gap:8,alignItems:"center",flex:1,minWidth:220}}><Search size={16}/><input aria-label="Search products" name="product-search" value={query} onChange={e=>setQuery(e.target.value)} placeholder="Search product, SKU, seller or category"/></label>
      <select aria-label="Filter product status" name="product-status" value={status} onChange={e=>setStatus(e.target.value)}><option value="all">All statuses</option><option value="pending_review">Pending review</option><option value="active">Approved / active</option><option value="suspended">Suspended</option><option value="removed">Rejected / removed</option></select>
      <button type="button" onClick={()=>setRefreshKey(v=>v+1)}><RefreshCw size={15}/> Refresh</button>
    </div></div>
    {message&&<div className="form-message" role="status">{message}</div>}
    {data&&<div className="metric-grid" style={{marginBottom:18}}><div className="metric-card"><span>Matching listings</span><strong>{data.pagination.totalItems}</strong></div><div className="metric-card"><span>Pending review</span><strong>{data.counts.pending_review||0}</strong></div><div className="metric-card"><span>Approved / active</span><strong>{data.counts.active||0}</strong></div><div className="metric-card"><span>Suspended</span><strong>{data.counts.suspended||0}</strong></div><div className="metric-card"><span>Low stock in view</span><strong>{data.items.filter(p=>p.status==="active"&&p.stock<=p.lowStockThreshold).length}</strong></div></div>}
    {data&&<div className="dashboard-card" style={{overflowX:"auto"}}><table style={{width:"100%",borderCollapse:"collapse",minWidth:900}}><thead><tr>{["Product","Seller","Category","Price","Stock","Status","Updated","Action"].map(label=><th scope="col" key={label} style={{textAlign:"left",padding:10}}>{label}</th>)}</tr></thead><tbody>{data.items.map(p=><tr key={p.id} style={{borderTop:"1px solid var(--border,#ddd)"}}><td style={{padding:10}}><strong>{p.name}</strong>{p.sku&&<small style={{display:"block"}}>SKU: {p.sku}</small>}</td><td style={{padding:10}}>{p.storeName||p.sellerName}</td><td style={{padding:10}}>{p.category}</td><td style={{padding:10}}>{money(p.price)}</td><td style={{padding:10}}>{p.stock}{p.stock<=p.lowStockThreshold&&<small style={{display:"block"}}>Low stock</small>}</td><td style={{padding:10}}>{p.status}</td><td style={{padding:10}}>{p.updatedAt?new Date(p.updatedAt).toLocaleDateString():"—"}</td><td style={{padding:10}}>{p.status==="pending_review"?<><button disabled={busyId===p.id} type="button" onClick={()=>void moderate(p,"active")}>Approve listing</button><button disabled={busyId===p.id} type="button" onClick={()=>void moderate(p,"removed")}>Reject</button></>:p.status==="active"?<button disabled={busyId===p.id} type="button" onClick={()=>void moderate(p,"suspended")}>Suspend</button>:p.status==="suspended"?<button disabled={busyId===p.id} type="button" onClick={()=>void moderate(p,"active")}>Restore</button>:<span>Review only</span>}</td></tr>)}</tbody></table>{data.items.length===0&&<p>No products match this filter.</p>}</div>}
  </div></main>;
}
