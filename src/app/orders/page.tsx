"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { ArrowLeft, PackageCheck, RefreshCcw, XCircle } from "lucide-react";

type Order = {
  _id: string;
  subtotal?: number;
  platformFee?: number;
  platformFeeBps?: number;
  deliveryFee?: number;
  total: number;
  currency: string;
  status: string;
  createdAt: string;
  items: Array<{ name: string; quantity: number }>;
  deliveryTracking?: { status?: string; senderName?: string; senderPhone?: string; vehicle?: string; deliveryTime?: string; note?: string; updatedAt?: string };
};

export default function OrdersPage() {
  const [orders, setOrders] = useState<Order[]>([]);
  const [message, setMessage] = useState("");
  const [loading, setLoading] = useState(true);

  async function load() {
    const r = await fetch("/api/orders", { cache: "no-store" });
    const d = await r.json().catch(() => ({}));
    setLoading(false);
    if (!r.ok) { setMessage(d.error || "Please sign in."); return; }
    setOrders(d.items || []);
  }
  useEffect(() => { void load(); }, []);

  async function cancel(id: string) {
    setMessage("");
    const r = await fetch(`/api/orders/${id}/cancel`, { method: "POST" });
    const d = await r.json().catch(() => ({}));
    if (!r.ok) { setMessage(d.error || "Unable to cancel."); return; }
    await load();
  }

  const money = (value: number, currency: string) =>
    new Intl.NumberFormat("en-GH", { style: "currency", currency: currency || "GHS" }).format(value || 0);

  return <main className="app-page"><div className="app-shell">
    <Link className="back-link" href="/"><ArrowLeft size={16}/> Kejetia Market</Link>
    <div className="page-title"><div><span className="section-kicker">ORDER CENTRE</span><h1>My orders</h1><p>Track every marketplace order from payment through delivery.</p></div><button className="button button-soft" onClick={load}><RefreshCcw size={15}/> Refresh</button></div>
    {loading ? <div className="loading-card">Loading orders…</div> : orders.length === 0 ? <div className="empty-large"><PackageCheck size={42}/><h2>No orders yet</h2><p>Once you check out, your order history will appear here.</p><Link href="/" className="button button-primary">Start shopping</Link></div> :
      <div className="order-list">{orders.map(order => <article key={order._id} className="order-card">
        <div><span className="order-status">{order.status.replaceAll("_"," ")}</span><h3>Order {order._id.slice(-8).toUpperCase()}</h3><p>{new Date(order.createdAt).toLocaleString()} · {order.items.reduce((n,i)=>n+i.quantity,0)} item(s)</p></div>
        <div className="order-money-breakdown">
          {typeof order.subtotal === "number" && <small>Subtotal: {money(order.subtotal, order.currency)}</small>}
          {typeof order.platformFee === "number" && <small>Platform fee (3.7%): {money(order.platformFee, order.currency)}</small>}
          <strong>{money(order.total, order.currency)}</strong>
          <small>Total paid / payable</small>
        </div>
        {order.deliveryTracking && <div className="detail-form-note"><b>Delivery tracking · {String(order.deliveryTracking.status || order.status).replaceAll("_"," ")}</b><small>Sender: {order.deliveryTracking.senderName || "Not assigned"} · Phone: {order.deliveryTracking.senderPhone || "Not provided"} · Vehicle: {order.deliveryTracking.vehicle || "Not provided"} · Expected / updated time: {order.deliveryTracking.deliveryTime || "Pending"}{order.deliveryTracking.note ? ` · ${order.deliveryTracking.note}` : ""}</small></div>}\n        {["pending_payment","processing"].includes(order.status) && <button className="button button-danger" onClick={() => cancel(order._id)}><XCircle size={15}/> Cancel</button>}
      </article>)}</div>}
    {message && <div className="form-message">{message}</div>}
  </div></main>;
}
