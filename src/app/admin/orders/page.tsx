"use client";

import AdminWorkspaceBrand from "@/components/AdminWorkspaceBrand";
import Link from "next/link";
import { useCallback, useEffect, useRef, useState } from "react";
import ActionControl from "@/components/ActionControl";
import { ArrowLeft, RefreshCw, ShieldCheck, Search } from "lucide-react";

type OrderRow = { id: string; status: string; createdAt: string | null; currency: string; subtotal: number | null; total: number | null; platformFee: number | null; itemCount: number; paymentStatus: string; hasDispute: boolean; deliveryStatus: string | null; inventoryRestored: boolean };
type Payload = { items: OrderRow[]; counts: Record<string, number>; pagination: { page: number; pageSize: number; totalItems: number; totalPages: number } };

export default function AdminOrdersPage() {
  const [data, setData] = useState<Payload | null>(null);
  const [message, setMessage] = useState("Loading orders…");
  const [status, setStatus] = useState("all");
  const [query, setQuery] = useState("");
  const requestIdRef = useRef(0);
  const loadOrders = useCallback(async () => {
    const requestId = ++requestIdRef.current;
    const params = new URLSearchParams({ page: "1", pageSize: "50", status });
    if (query.trim()) params.set("q", query.trim());
    try {
      const response = await fetch("/api/admin/orders?" + params.toString(), { cache: "no-store" });
      const payload = await response.json();
      if (!response.ok) throw new Error("Unable to load historical orders.");
      if (requestId === requestIdRef.current) { setData(payload); setMessage(""); }
    } catch (error) {
      if (requestId === requestIdRef.current) {
        setData(null);
        setMessage("Unable to load historical orders. Please try again.");
      }
      throw error;
    }
  }, [status, query]);
  useEffect(() => {
    void loadOrders().catch(() => {});
    return () => { requestIdRef.current += 1; };
  }, [loadOrders]);
  const money = (value: number | null, currency: string) => value === null ? "—" : new Intl.NumberFormat("en-GH", { style: "currency", currency: currency === "GHS" ? "GHS" : "GHS" }).format(value);
  return <main className="app-page"><div className="app-shell">
    <AdminWorkspaceBrand />
    <Link href="/super-admin" className="back-link"><ArrowLeft size={16} /> Super Admin dashboard</Link>
    <div className="page-title"><div><span className="section-kicker">SUPER ADMIN / OPERATIONS</span><h1>Historical order records</h1><p>Read-only access to legacy order, payment and fulfilment records for audit and historical support. New marketplace purchases are arranged directly between buyers and vendors. This panel does not represent a new Kejetia checkout.</p></div><span className="account-role"><ShieldCheck size={15} /> Recent MFA required</span></div>
    <div className="dashboard-card" style={{ marginBottom: 18 }}><div style={{ display:"flex", gap:10, flexWrap:"wrap", alignItems:"center" }}>
      <label style={{display:"flex",gap:8,alignItems:"center",flex:1,minWidth:220}}><Search size={16}/><input aria-label="Search orders" name="order-search" value={query} onChange={e=>setQuery(e.target.value)} placeholder="Search order ID, item or payment reference" /></label>
      <select aria-label="Filter by order status" name="order-status" value={status} onChange={e=>setStatus(e.target.value)}><option value="all">All statuses</option>{["pending_payment","processing","paid","packed","shipped","out_for_delivery","partially_fulfilled","delivered","cancelled","refunded"].map(value=><option key={value} value={value}>{value.replaceAll("_"," ")}</option>)}</select>
      <ActionControl onAction={loadOrders} runningLabel="Refreshing…" successMessage="Orders refreshed." errorMessage="Unable to refresh orders. Please try again."><RefreshCw size={15}/> Refresh</ActionControl>
    </div></div>
    {data && <div className="metric-grid" style={{marginBottom:18}}><div className="metric-card"><span>Matching orders</span><strong>{data.pagination.totalItems}</strong></div><div className="metric-card"><span>Disputes in view</span><strong>{data.items.filter(item=>item.hasDispute).length}</strong></div><div className="metric-card"><span>Payment not verified</span><strong>{data.items.filter(item=>item.paymentStatus!=="paid").length}</strong></div><div className="metric-card"><span>Inventory restore flag</span><strong>{data.items.filter(item=>item.inventoryRestored).length}</strong></div></div>}
    {message && <div className="form-message" role="status">{message}</div>}
    {data && <div className="dashboard-card" style={{overflowX:"auto"}}><table style={{width:"100%",borderCollapse:"collapse",minWidth:850}}><thead><tr>{["Order","Created","Status","Payment","Items","Total","Dispute","Delivery"].map(label=><th key={label} scope="col" style={{textAlign:"left",padding:10}}>{label}</th>)}</tr></thead><tbody>{data.items.map(order=><tr key={order.id} style={{borderTop:"1px solid var(--border,#ddd)"}}><td style={{padding:10}}><code>{order.id.slice(-10)}</code></td><td style={{padding:10}}>{order.createdAt ? new Date(order.createdAt).toLocaleString() : "—"}</td><td style={{padding:10}}>{order.status}</td><td style={{padding:10}}>{order.paymentStatus}</td><td style={{padding:10}}>{order.itemCount}</td><td style={{padding:10}}>{money(order.total,order.currency)}</td><td style={{padding:10}}>{order.hasDispute ? "Review required" : "—"}</td><td style={{padding:10}}>{order.deliveryStatus || "Not recorded"}</td></tr>)}</tbody></table>{data.items.length===0 && <p>No orders match this filter.</p>}</div>}
  </div></main>;
}
