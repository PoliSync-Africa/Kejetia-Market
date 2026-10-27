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
  payment?: { status?: string; provider?: string | null; reference?: string | null };
  shipping?: { fullName?: string; phone?: string; addressLine1?: string; city?: string; region?: string; country?: string };
  deliveryHistory?: Array<{ status?: string; senderName?: string; senderPhone?: string; vehicle?: string; deliveryTime?: string; from?: string; to?: string; note?: string; sellerName?: string; sellerId?: string; createdAt?: string | Date }>;
  reviews?: { seller?: unknown; platform?: unknown };
  deliveryTracking?: { status?: string; senderName?: string; senderPhone?: string; vehicle?: string; deliveryTime?: string; from?: string; to?: string; note?: string; updatedAt?: string };
};

export default function OrdersPage() {
  const [orders, setOrders] = useState<Order[]>([]);
  const [message, setMessage] = useState("");
  const [loading, setLoading] = useState(true);
  const [ratings, setRatings] = useState<Record<string, { seller?: number; platform?: number }>>({});
  const [reviewNotes, setReviewNotes] = useState<Record<string, string>>({});

  async function load() {
    const r = await fetch("/api/orders", { cache: "no-store" });
    const d = await r.json().catch(() => ({}));
    setLoading(false);
    if (!r.ok) { setMessage(d.error || "Please sign in."); return; }
    setOrders(d.items || []);
  }
  useEffect(() => { void load(); }, []);

  async function submitRating(orderId: string, type: "seller" | "platform") {
    setMessage("");
    const rating = ratings[orderId]?.[type];
    if (!rating) { setMessage(`Choose a ${type} rating first.`); return; }
    const r = await fetch(`/api/orders/${orderId}/reviews`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ type, rating, comment: reviewNotes[orderId] || "" }) });
    const d = await r.json().catch(() => ({}));
    if (!r.ok) { setMessage(d.error || "Unable to submit rating."); return; }
    setMessage(type === "seller" ? "Seller rating saved. You can now rate Kejetia Market." : "Thank you. Your platform rating has been saved.");
    await load();
  }

  async function cancel(id: string) {
    setMessage("");
    const r = await fetch(`/api/orders/${id}/cancel`, { method: "POST" });
    const d = await r.json().catch(() => ({}));
    if (!r.ok) { setMessage(d.error || "Unable to cancel."); return; }
    await load();
  }

  const money = (value: number, currency: string) =>
    new Intl.NumberFormat("en-GH", { style: "currency", currency: currency || "GHS" }).format(value || 0);

  return <main className="app-page"><div className="app-shell orders-print-area">
    <Link className="back-link" href="/"><ArrowLeft size={16}/> Kejetia Market</Link>
    <div className="page-title"><div><span className="section-kicker">ORDER CENTRE</span><h1>My orders</h1><p>Track every marketplace order from payment through delivery.</p></div><button className="button button-soft" onClick={load}><RefreshCcw size={15}/> Refresh</button></div>
    {loading ? <div className="loading-card">Loading orders…</div> : orders.length === 0 ? <div className="empty-large"><PackageCheck size={42}/><h2>No orders yet</h2><p>Once you check out, your order history will appear here.</p><Link href="/" className="button button-primary">Start shopping</Link></div> :
      <div className="order-list">{orders.map(order => <article key={order._id} className="order-card">
        <div><span className="order-status">{order.status.replaceAll("_"," ")}</span><h3>Order {order._id.slice(-8).toUpperCase()}</h3><p>{new Date(order.createdAt).toLocaleString()} · {order.items.reduce((n,i)=>n+i.quantity,0)} item(s)</p></div>
        <div className="order-money-breakdown">
          {typeof order.subtotal === "number" && <small>Subtotal: {money(order.subtotal, order.currency)}</small>}
          {typeof order.platformFee === "number" && <small>Platform fee (3.7%): {money(order.platformFee, order.currency)}</small>}
          <strong>{money(order.total, order.currency)}</strong>
          <div className="receipt-actions"><button type="button" className="button button-soft" onClick={() => window.print()}>Print / Save receipt</button></div>
          <small>Total paid / payable</small>
        </div>
        <div className="detail-form-note"><b>Payment · {String(order.payment?.status || (order.status === "pending_payment" ? "unpaid" : "pending")).replaceAll("_"," ")}</b><small>{order.payment?.reference ? `Payment reference: ${order.payment.reference}` : "Payment is only confirmed when the payment provider verifies it."}</small></div>
        <div className="detail-form-note"><b>Delivery status · {String(order.deliveryTracking?.status || "pending_delivery").replaceAll("_"," ")}</b><small>{order.deliveryTracking?.status === "delivered" ? "All sellers have confirmed delivery." : order.deliveryTracking?.status === "partially_fulfilled" ? "Some items are in transit or delivered. Other sellers are still completing delivery." : order.deliveryTracking?.status === "handed_to_driver" ? "Order handed to the driver and in transit." : "Seller has not handed this order to a driver yet."}</small>
        {order.deliveryTracking?.status !== "pending_delivery" && order.deliveryTracking && <small>Driver: {order.deliveryTracking.senderName || "Not assigned"} · Phone: {order.deliveryTracking.senderPhone || "Not provided"} · Vehicle registration: {order.deliveryTracking.vehicle || "Not provided"} · Delivery time: {order.deliveryTracking.deliveryTime || "Not provided"} · From: {order.deliveryTracking.from || "Not provided"} · To: {order.deliveryTracking.to || "Not provided"}</small>}
        {order.deliveryTracking?.note && <small>Update: {order.deliveryTracking.note}</small>}
        {order.deliveryTracking?.status === "delivered" && <div className="detail-form-note"><b>Rate your experience</b><label htmlFor={`review-note-${order._id}`}>Optional review comment</label><textarea id={`review-note-${order._id}`} value={reviewNotes[order._id] || ""} onChange={event => setReviewNotes(old => ({ ...old, [order._id]: event.target.value.slice(0, 500) }))} maxLength={500} rows={2} placeholder="Share a brief note about your delivery or experience." /><p>Step 1 of 2 · Rate the seller</p><div className="rating-actions">{[1,2,3,4,5].map(n=><button type="button" key={`seller-${n}`} className="button button-soft" aria-pressed={ratings[order._id]?.seller===n} onClick={()=>setRatings(old=>({...old,[order._id]:{...old[order._id],seller:n}}))}>{n}★</button>)}</div><button className="button button-primary" onClick={()=>submitRating(order._id,"seller")}>Submit seller rating</button><p>Step 2 of 2 · Rate Kejetia Market</p><div className="rating-actions">{[1,2,3,4,5].map(n=><button type="button" key={`platform-${n}`} className="button button-soft" aria-pressed={ratings[order._id]?.platform===n} disabled={!order.reviews?.seller} onClick={()=>setRatings(old=>({...old,[order._id]:{...old[order._id],platform:n}}))}>{n}★</button>)}</div><button className="button button-primary" disabled={!order.reviews?.seller} onClick={()=>submitRating(order._id,"platform")}>Submit platform rating</button></div>}
        {Boolean(order.deliveryHistory?.length) && <ol className="delivery-history">{order.deliveryHistory?.slice().reverse().map((event,index)=><li key={`${order._id}-delivery-${index}`}><b>{String(event.status || "update").replaceAll("_"," ")}{event.sellerName ? ` · ${event.sellerName}` : ""}</b><small>{event.createdAt ? new Date(event.createdAt).toLocaleString() : "Time not recorded"}{event.note ? ` · ${event.note}` : ""}</small></li>)}</ol>}
        </div>
        {["pending_payment","processing"].includes(order.status) && <button className="button button-danger" onClick={() => cancel(order._id)}><XCircle size={15}/> Cancel</button>}
      </article>)}</div>}
    {message && <div className="form-message">{message}</div>}
  </div></main>;
}
