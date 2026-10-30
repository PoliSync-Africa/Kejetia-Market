"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { ArrowLeft, Check, CheckCircle2, ChevronDown, ChevronUp, Clock3, Copy, ExternalLink, MapPin, Package, PackageCheck, Phone, RefreshCcw, Search, ShieldCheck, Truck, XCircle } from "lucide-react";

type DeliveryTracking = {
  status?: string;
  senderName?: string;
  senderPhone?: string;
  vehicle?: string;
  deliveryTime?: string;
  from?: string;
  to?: string;
  note?: string;
  updatedAt?: string;
};
type DeliveryEvent = DeliveryTracking & {
  event?: string;
  sellerName?: string;
  createdAt?: string | Date;
};
type CustomerNotification = {
  _id: string;
  orderId: string;
  type: string;
  title: string;
  message: string;
  createdAt: string;
  readAt?: string | null;
  estimatedReadyWindow?: { startAt?: string; endAt?: string };
};

type Order = {
  _id: string;
  subtotal?: number;
  platformFee?: number;
  deliveryFee?: number;
  total: number;
  currency: string;
  status: string;
  createdAt: string;
  updatedAt?: string;
  items: Array<{ name: string; quantity: number; image?: string; unitPrice?: number; sellerName?: string }>;
  payment?: { status?: string; provider?: string | null; reference?: string | null };
  shipping?: { fullName?: string; phone?: string; addressLine1?: string; addressLine2?: string; city?: string; region?: string; country?: string };
  deliveryHistory?: DeliveryEvent[];
  reviews?: { seller?: unknown; platform?: unknown };
  deliveryTracking?: DeliveryTracking;
  sellerDeliveryTracking?: Record<string, DeliveryTracking>;
  estimatedReadyWindow?: { startAt?: string | Date; endAt?: string | Date; timeZone?: string; basis?: string };
};

const FILTERS = [
  { id: "all", label: "All orders" },
  { id: "active", label: "In progress" },
  { id: "pending_payment", label: "Payment pending" },
  { id: "handed_to_driver", label: "In transit" },
  { id: "delivered", label: "Delivered" },
  { id: "cancelled", label: "Cancelled" }
] as const;

function formatReadyEstimate(window?: Order["estimatedReadyWindow"]) {
  if (!window?.startAt || !window?.endAt) return "";
  const formatter = new Intl.DateTimeFormat("en-GH", { timeZone: "Africa/Accra", weekday: "short", day: "numeric", month: "short", hour: "numeric", minute: "2-digit", hour12: true });
  const start = new Date(window.startAt);
  const end = new Date(window.endAt);
  if (!Number.isFinite(start.getTime()) || !Number.isFinite(end.getTime())) return "";
  return `${formatter.format(start)} – ${formatter.format(end)} (Ghana time)`;
}

function labelStatus(value?: string) {
  return String(value || "pending").replaceAll("_", " ").replace(/\b\w/g, (letter) => letter.toUpperCase());
}

function statusTone(status: string) {
  if (status === "delivered") return "complete";
  if (status === "cancelled" || status === "failed") return "danger";
  if (status === "handed_to_driver" || status === "partially_fulfilled" || status === "shipped") return "moving";
  return "waiting";
}

function progressIndex(order: Order) {
  if (order.status === "cancelled") return -1;
  if (order.deliveryTracking?.status === "delivered" || order.status === "delivered") return 3;
  if (order.deliveryTracking?.status === "handed_to_driver" || order.deliveryTracking?.status === "partially_fulfilled" || order.status === "shipped" || order.status === "partially_fulfilled") return 2;
  if (order.payment?.status === "paid" || ["paid", "processing"].includes(order.status)) return 1;
  return 0;
}

export default function OrdersPage() {
  const [orders, setOrders] = useState<Order[]>([]);
  const [notifications, setNotifications] = useState<CustomerNotification[]>([]);
  const [message, setMessage] = useState("");
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [query, setQuery] = useState("");
  const [filter, setFilter] = useState<string>("all");
  const [expanded, setExpanded] = useState<Record<string, boolean>>({});
  const [receiptOrderId, setReceiptOrderId] = useState("");
  const [copied, setCopied] = useState("");
  const [ratings, setRatings] = useState<Record<string, { seller?: number; platform?: number }>>({});
  const [reviewNotes, setReviewNotes] = useState<Record<string, string>>({});

  async function load(silent = false) {
    if (silent) setRefreshing(true);
    else setLoading(true);
    setMessage("");
    try {
      const response = await fetch("/api/orders", { cache: "no-store" });
      const data = await response.json().catch(() => ({}));
      if (!response.ok) {
        setMessage(data.error || "Please sign in to view your orders.");
        setOrders([]);
        return;
      }
      setOrders(Array.isArray(data.items) ? data.items : []);
      const notificationResponse = await fetch("/api/notifications", { cache: "no-store" });
      const notificationData = await notificationResponse.json().catch(() => ({}));
      if (notificationResponse.ok) setNotifications(Array.isArray(notificationData.items) ? notificationData.items : []);
    } catch {
      setMessage("Orders could not be loaded. Check your connection and try again.");
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }

  useEffect(() => { void load(); }, []);

  const counts = useMemo(() => ({
    all: orders.length,
    active: orders.filter((order) => !["delivered", "cancelled"].includes(order.status)).length,
    pending_payment: orders.filter((order) => order.payment?.status !== "paid" && order.status === "pending_payment").length,
    handed_to_driver: orders.filter((order) => ["handed_to_driver", "partially_fulfilled", "shipped"].includes(order.deliveryTracking?.status || order.status)).length,
    delivered: orders.filter((order) => order.status === "delivered" || order.deliveryTracking?.status === "delivered").length,
    cancelled: orders.filter((order) => order.status === "cancelled").length
  }), [orders]);

  const visibleOrders = useMemo(() => {
    const term = query.trim().toLowerCase();
    return orders.filter((order) => {
      const deliveryStatus = order.deliveryTracking?.status || "";
      const matchesFilter = filter === "all" ||
        (filter === "active" && !["delivered", "cancelled"].includes(order.status)) ||
        (filter === "pending_payment" && order.payment?.status !== "paid" && order.status === "pending_payment") ||
        (filter === "handed_to_driver" && ["handed_to_driver", "partially_fulfilled", "shipped"].includes(deliveryStatus || order.status)) ||
        (filter === "delivered" && (order.status === "delivered" || deliveryStatus === "delivered")) ||
        (filter === "cancelled" && order.status === "cancelled");
      const searchable = [order._id, order.status, order.payment?.reference, order.deliveryTracking?.senderName, order.deliveryTracking?.vehicle, order.shipping?.city, order.shipping?.region, ...order.items.map((item) => item.name)].join(" ").toLowerCase();
      return matchesFilter && (!term || searchable.includes(term));
    });
  }, [orders, query, filter]);

  async function markNotificationRead(id: string) {
    const response = await fetch("/api/notifications", { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ id }) });
    if (response.ok) setNotifications((current) => current.map((item) => item._id === id ? { ...item, readAt: new Date().toISOString() } : item));
  }

  async function submitRating(orderId: string, type: "seller" | "platform") {
    setMessage("");
    const rating = ratings[orderId]?.[type];
    if (!rating) { setMessage(`Choose a ${type} rating first.`); return; }
    const response = await fetch(`/api/orders/${orderId}/reviews`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ type, rating, comment: reviewNotes[orderId] || "" })
    });
    const data = await response.json().catch(() => ({}));
    if (!response.ok) { setMessage(data.error || "Unable to submit rating."); return; }
    setMessage(type === "seller" ? "Seller rating saved. You can now rate Kejetia Market Online Shopping Mall." : "Thank you. Your platform rating has been saved.");
    await load(true);
  }

  async function cancel(id: string) {
    if (!window.confirm("Cancel this order? This action cannot be undone.")) return;
    setMessage("");
    const response = await fetch(`/api/orders/${id}/cancel`, { method: "POST" });
    const data = await response.json().catch(() => ({}));
    if (!response.ok) { setMessage(data.error || "Unable to cancel this order."); return; }
    setMessage("Order cancelled.");
    await load(true);
  }

  async function copyTracking(id: string) {
    try {
      await navigator.clipboard.writeText(id);
      setCopied(id);
      window.setTimeout(() => setCopied(""), 1800);
    } catch {
      setMessage("Copy is unavailable in this browser. You can select the order number to copy it.");
    }
  }

  const money = (value: number, currency: string) =>
    new Intl.NumberFormat("en-GH", { style: "currency", currency: currency || "GHS" }).format(value || 0);

  return (
    <main className={`app-page orders-tracking-page ${receiptOrderId ? "print-receipt-only" : ""}`}>
      <div className="app-shell orders-print-area">
        <Link className="back-link" href="/"><ArrowLeft size={16} /> Kejetia Market Online Shopping Mall</Link>

        <section className="tracking-hero">
          <div className="tracking-hero-copy">
            <span className="section-kicker">YOUR PURCHASES · LIVE ORDER CENTRE</span>
            <h1>Every order, <em>in view.</em></h1>
            <p>Follow payment confirmation, seller preparation, dispatch and delivery updates in one secure place.</p>
            <div className="tracking-hero-assurances">
              <span><ShieldCheck size={15} /> Private to your account</span>
              <span><RefreshCcw size={15} /> Updates from sellers</span>
            </div>
          </div>
          <div className="tracking-hero-art" aria-hidden="true">
            <div className="tracking-orbit tracking-orbit-one" />
            <div className="tracking-orbit tracking-orbit-two" />
            <div className="tracking-package-icon"><PackageCheck size={48} strokeWidth={1.4} /></div>
            <span className="tracking-float tracking-float-top"><CheckCircle2 size={16} /> Payment secure</span>
            <span className="tracking-float tracking-float-bottom"><Truck size={16} /> Delivery updates</span>
          </div>
        </section>

        {notifications.length > 0 && (
          <section className="tracking-notifications" aria-label="Order notifications">
            <div className="tracking-section-heading">
              <div><span className="section-kicker">ORDER UPDATES</span><h2>Payment and preparation notices</h2></div>
              <span>{notifications.filter((item) => !item.readAt).length} unread</span>
            </div>
            <div className="tracking-notification-list">
              {notifications.map((item) => (
                <article className={item.readAt ? "tracking-notification read" : "tracking-notification unread"} key={item._id}>
                  <span className="tracking-notification-icon"><CheckCircle2 size={18} /></span>
                  <div className="tracking-notification-copy">
                    <strong>{item.title}</strong>
                    <p>{item.message}</p>
                    {item.estimatedReadyWindow?.startAt && item.estimatedReadyWindow?.endAt && (
                      <small>Estimated ready: {formatReadyEstimate({ startAt: item.estimatedReadyWindow.startAt, endAt: item.estimatedReadyWindow.endAt })}</small>
                    )}
                    <small>{new Intl.DateTimeFormat("en-GH", { dateStyle: "medium", timeStyle: "short", timeZone: "Africa/Accra" }).format(new Date(item.createdAt))} · Ghana time</small>
                  </div>
                  <Link href={`/orders?order=${encodeURIComponent(item.orderId)}`} className="button button-soft">View order</Link>
                  {!item.readAt && <button type="button" className="button button-soft" onClick={() => void markNotificationRead(item._id)}>Mark read</button>}
                </article>
              ))}
            </div>
          </section>
        )}

        <section className="tracking-summary" aria-label="Order summary">
          <div><span className="tracking-summary-icon"><Package size={18} /></span><small>Total orders</small><strong>{counts.all}</strong></div>
          <div><span className="tracking-summary-icon"><Clock3 size={18} /></span><small>In progress</small><strong>{counts.active}</strong></div>
          <div><span className="tracking-summary-icon"><Truck size={18} /></span><small>In transit</small><strong>{counts.handed_to_driver}</strong></div>
          <div><span className="tracking-summary-icon"><CheckCircle2 size={18} /></span><small>Delivered</small><strong>{counts.delivered}</strong></div>
        </section>

        <section className="tracking-toolbar" aria-label="Search and filter orders">
          <label className="tracking-search"><Search size={18} /><input value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Search order number, product, driver or location" aria-label="Search orders" /><kbd>⌕</kbd></label>
          <button type="button" className="button button-soft tracking-refresh" onClick={() => void load(true)} disabled={refreshing}>
            <RefreshCcw size={15} className={refreshing ? "tracking-spin" : ""} /> {refreshing ? "Refreshing" : "Refresh orders"}
          </button>
        </section>

        <div className="tracking-filter-row" role="group" aria-label="Filter orders">
          {FILTERS.map((item) => (
            <button key={item.id} type="button" className={filter === item.id ? "tracking-filter active" : "tracking-filter"} onClick={() => setFilter(item.id)}>
              {item.label}<span>{counts[item.id as keyof typeof counts]}</span>
            </button>
          ))}
        </div>

        {loading ? <div className="loading-card tracking-empty"><RefreshCcw size={26} className="tracking-spin" /><strong>Loading your orders</strong><span>Fetching your latest order and delivery updates.</span></div> :
          orders.length === 0 ? <div className="empty-large tracking-empty"><PackageCheck size={42} /><h2>No orders yet</h2><p>After checkout, your orders and tracking details will appear here.</p><Link href="/" className="button button-primary">Explore the marketplace</Link></div> :
          visibleOrders.length === 0 ? <div className="empty-large tracking-empty"><Search size={34} /><h2>No matching orders</h2><p>Try a different search or choose another order status.</p><button type="button" className="button button-soft" onClick={() => { setQuery(""); setFilter("all"); }}>Clear filters</button></div> :
          <div className="order-list tracking-order-list">
            {visibleOrders.map((order) => {
              const orderCode = order._id.slice(-8).toUpperCase();
              const delivery = order.deliveryTracking;
              const step = progressIndex(order);
              const cancelled = order.status === "cancelled";
              const events = (order.deliveryHistory || []).slice().sort((a, b) => new Date(b.createdAt || 0).getTime() - new Date(a.createdAt || 0).getTime());
              const isExpanded = Boolean(expanded[order._id]);
              const totalItems = (order.items || []).reduce((sum, item) => sum + (Number(item.quantity) || 0), 0);
              return (
                <article key={order._id} className={`order-card tracking-order-card ${receiptOrderId === order._id ? "receipt-print-target" : ""}`}>
                  <div className="receipt-branding"><strong>Kejetia Market Online Shopping Mall</strong><span>RECEIPT</span></div>
                  <header className="tracking-order-header">
                    <div className="tracking-order-ident">
                      <span className={`tracking-status-pill ${statusTone(delivery?.status || order.status)}`}><span />{labelStatus(delivery?.status || order.status)}</span>
                      <h2>Order #{orderCode}</h2>
                      <p>Placed {new Date(order.createdAt).toLocaleString("en-GH", { dateStyle: "medium", timeStyle: "short" })} <span>·</span> {totalItems} item{totalItems === 1 ? "" : "s"}</p>
                    </div>
                    <div className="tracking-order-total"><small>Order total</small><strong>{money(order.total, order.currency)}</strong><button type="button" onClick={() => void copyTracking(order._id)} className="tracking-copy"><Copy size={13} />{copied === order._id ? "Copied" : "Copy order ID"}</button></div>
                  </header>

                  {order.payment?.status === "paid" && !cancelled && order.status !== "delivered" && formatReadyEstimate(order.estimatedReadyWindow) && (
                    <div className="tracking-update-heading" role="status" aria-live="polite">
                      <div>
                        <span className="tracking-mini-heading"><Clock3 size={15} /> ESTIMATED ORDER READINESS</span>
                        <strong>{formatReadyEstimate(order.estimatedReadyWindow)}</strong>
                        <p>Preparation estimate only. We’ll update this page when the seller confirms your order is ready; delivery timing is provided separately.</p>
                      </div>
                    </div>
                  )}

                  {cancelled ? <div className="tracking-cancelled"><XCircle size={19} /><div><strong>This order was cancelled</strong><p>Check the payment section below for the latest payment state or contact support if you need help.</p></div></div> :
                    <div className="tracking-progress" aria-label="Order progress">
                      {[
                        { title: "Order placed", caption: "Order received", icon: Package },
                        { title: "Payment", caption: order.payment?.status === "paid" ? "Payment confirmed" : "Awaiting confirmation", icon: ShieldCheck },
                        { title: "On the way", caption: delivery?.status === "handed_to_driver" || step >= 2 ? "Handed to driver" : "Dispatch pending", icon: Truck },
                        { title: "Delivered", caption: step === 3 ? "Delivery confirmed" : "Awaiting delivery", icon: Check }
                      ].map((item, index) => {
                        const Icon = item.icon;
                        const complete = step >= index || (index === 0 && !cancelled);
                        const current = step === index;
                        return <div key={item.title} className={`tracking-step ${complete ? "done" : ""} ${current ? "current" : ""}`}><span className="tracking-step-icon"><Icon size={16} /></span><div><strong>{item.title}</strong><small>{item.caption}</small></div></div>;
                      })}
                    </div>
                  }

                  <div className="tracking-order-body">
                    <div className="tracking-item-preview">
                      {(order.items || []).slice(0, 3).map((item, index) => (
                        <div className="tracking-item" key={`${order._id}-item-${index}`}>
                          {item.image ? <img src={item.image} alt="" loading="lazy" /> : <span className="tracking-item-placeholder"><Package size={20} /></span>}
                          <div><strong>{item.name}</strong><small>Qty: {item.quantity}{item.sellerName ? ` · ${item.sellerName}` : ""}</small></div>
                          {typeof item.unitPrice === "number" && <b>{money(item.unitPrice * item.quantity, order.currency)}</b>}
                        </div>
                      ))}
                      {(order.items || []).length > 3 && <small className="tracking-more-items">+ {(order.items || []).length - 3} more item(s)</small>}
                    </div>
                    <div className="tracking-destination">
                      <span className="tracking-mini-heading"><MapPin size={15} /> DELIVERY DESTINATION</span>
                      <strong>{order.shipping?.fullName || "Recipient"}</strong>
                      <p>{[order.shipping?.addressLine1, order.shipping?.addressLine2, order.shipping?.city, order.shipping?.region, order.shipping?.country].filter(Boolean).join(", ") || "Delivery address not available"}</p>
                      {order.shipping?.phone && <a href={`tel:${order.shipping.phone}`}><Phone size={13} /> {order.shipping.phone}</a>}
                    </div>
                  </div>

                  <div className="tracking-update-panel">
                    <div className="tracking-update-heading"><div><span className="tracking-mini-heading"><Truck size={15} /> DELIVERY TRACKING</span><strong>{delivery?.status === "delivered" ? "Delivery confirmed" : delivery?.status === "handed_to_driver" ? "Your order is on the way" : delivery?.status === "partially_fulfilled" ? "Some items are on the way" : "Waiting for dispatch"}</strong></div><span className={`tracking-status-pill ${statusTone(delivery?.status || "pending_delivery")}`}><span />{labelStatus(delivery?.status || "pending_delivery")}</span></div>
                    {delivery?.status && delivery.status !== "pending_delivery" ? <div className="tracking-driver-grid">
                      <div><small>Driver / rider</small><strong>{delivery.senderName || "Not provided"}</strong></div>
                      <div><small>Contact</small><strong>{delivery.senderPhone ? <a href={`tel:${delivery.senderPhone}`}>{delivery.senderPhone}</a> : "Not provided"}</strong></div>
                      <div><small>Vehicle registration</small><strong>{delivery.vehicle || "Not provided"}</strong></div>
                      <div><small>Delivery time</small><strong>{delivery.deliveryTime || "Not provided"}</strong></div>
                      <div><small>Dispatch from</small><strong>{delivery.from || "Not provided"}</strong></div>
                      <div><small>Delivering to</small><strong>{delivery.to || "Not provided"}</strong></div>
                    </div> : <p className="tracking-update-copy">The seller has not recorded a dispatch yet. This panel will show driver details and delivery information once provided.</p>}
                    {delivery?.note && <p className="tracking-driver-note"><strong>Latest note:</strong> {delivery.note}</p>}
                    {delivery?.updatedAt && <small className="tracking-last-updated">Last tracking update: {new Date(delivery.updatedAt).toLocaleString("en-GH", { dateStyle: "medium", timeStyle: "short" })}</small>}
                  </div>

                  {events.length > 0 && <div className="tracking-history">
                    <button type="button" className="tracking-history-toggle" aria-expanded={isExpanded} onClick={() => setExpanded((current) => ({ ...current, [order._id]: !current[order._id] }))}>
                      <span><Clock3 size={16} /> Delivery activity <small>{events.length} update{events.length === 1 ? "" : "s"}</small></span>{isExpanded ? <ChevronUp size={17} /> : <ChevronDown size={17} />}
                    </button>
                    {isExpanded && <ol className="tracking-event-list">{events.map((event, index) => <li key={`${order._id}-event-${index}`}><span className="tracking-event-dot"><Check size={12} /></span><div><strong>{labelStatus(event.event || event.status)}{event.sellerName ? ` · ${event.sellerName}` : ""}</strong><p>{event.note || "Delivery tracking was updated."}</p><small>{event.createdAt ? new Date(event.createdAt).toLocaleString("en-GH", { dateStyle: "medium", timeStyle: "short" }) : "Time not recorded"}</small></div></li>)}</ol>}
                  </div>}

                  <footer className="tracking-order-footer">
                    <div className="tracking-payment-state"><ShieldCheck size={16} /><span><strong>Payment: {labelStatus(order.payment?.status || (order.status === "pending_payment" ? "unpaid" : "pending"))}</strong><small>{order.payment?.reference ? `Reference: ${order.payment.reference}` : "Only verified provider payments are treated as confirmed."}</small></span></div>
                    <div className="tracking-actions">
                      {order.payment?.status === "paid" && <button type="button" className="button button-soft" onClick={() => { setReceiptOrderId(order._id); window.setTimeout(() => window.print(), 100); }}>Print / Save receipt as PDF</button>}
                      {["pending_payment", "processing"].includes(order.status) && <button type="button" className="button button-danger" onClick={() => void cancel(order._id)}><XCircle size={15} /> Cancel order</button>}
                      <Link className="button button-soft" href="/help">Get help <ExternalLink size={14} /></Link>
                    </div>
                  </footer>

                  {delivery?.status === "delivered" && <div className="tracking-review">
                    <div><strong>How was your experience?</strong><p>Rate the seller first, then share your experience with Kejetia Market Online Shopping Mall.</p></div>
                    <label>Optional review<textarea value={reviewNotes[order._id] || ""} onChange={(event) => setReviewNotes((old) => ({ ...old, [order._id]: event.target.value.slice(0, 500) }))} maxLength={500} rows={2} placeholder="Share a brief note about your order." /></label>
                    <div className="tracking-rating-group"><span>Seller</span>{[1, 2, 3, 4, 5].map((number) => <button type="button" key={`seller-${number}`} aria-pressed={ratings[order._id]?.seller === number} className={ratings[order._id]?.seller === number ? "tracking-star selected" : "tracking-star"} onClick={() => setRatings((old) => ({ ...old, [order._id]: { ...old[order._id], seller: number } }))}>{number}★</button>)}<button className="button button-primary" type="button" onClick={() => void submitRating(order._id, "seller")}>Submit</button></div>
                    <div className="tracking-rating-group"><span>Platform</span>{[1, 2, 3, 4, 5].map((number) => <button type="button" key={`platform-${number}`} disabled={!order.reviews?.seller} aria-pressed={ratings[order._id]?.platform === number} className={ratings[order._id]?.platform === number ? "tracking-star selected" : "tracking-star"} onClick={() => setRatings((old) => ({ ...old, [order._id]: { ...old[order._id], platform: number } }))}>{number}★</button>)}<button className="button button-primary" type="button" disabled={!order.reviews?.seller} onClick={() => void submitRating(order._id, "platform")}>Submit</button></div>
                  </div>}
                </article>
              );
            })}
          </div>}

        {message && <div className="form-message" role="status">{message}</div>}
        <p className="tracking-privacy-note"><ShieldCheck size={14} /> Order and delivery details are visible only to the signed-in buyer and authorised marketplace participants.</p>
      </div>
    </main>
  );
}
