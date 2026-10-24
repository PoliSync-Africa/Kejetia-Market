"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { ArrowLeft, BarChart3, Coins, ReceiptText, ShieldCheck } from "lucide-react";

export default function FinancePage(){
 const [data,setData]=useState<any>(null);const [message,setMessage]=useState("Loading…");
 useEffect(()=>{fetch("/api/admin/finance/overview",{cache:"no-store"}).then(async r=>{const d=await r.json();if(!r.ok)throw new Error(d.error||"Access denied.");setData(d);setMessage("");}).catch(e=>setMessage(e.message));},[]);
 return <main className="app-page"><div className="app-shell"><Link href="/account" className="back-link"><ArrowLeft size={16}/> Account</Link><div className="page-title"><div><span className="section-kicker">SUPER ADMIN / FINANCE</span><h1>Marketplace finance</h1><p>Read-only financial overview based on verified paid orders and the internal ledger.</p></div></div>
 {data?<div className="metric-grid"><div className="metric-card"><ReceiptText/><span>Paid orders</span><strong>{data.orders.paid}</strong></div><div className="metric-card"><Coins/><span>Gross processed</span><strong>GHS {Number(data.ledger.gross||0).toFixed(2)}</strong></div><div className="metric-card"><BarChart3/><span>Platform fees</span><strong>GHS {Number(data.ledger.platformFee||0).toFixed(2)}</strong></div><div className="metric-card"><ShieldCheck/><span>Seller net</span><strong>GHS {Number(data.ledger.sellerNet||0).toFixed(2)}</strong></div></div>:<div className="form-message">{message}</div>}
 </div></main>;
}
