"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import Image from "next/image";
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
type OrderPagination = {
  page: number;
  pageSize: number;
  totalItems: number;
  totalPages: number;
  hasPreviousPage: boolean;
  hasNextPage: boolean;
};

type OrderCounts = {
  all: number;
  active: number;
  pending_payment: number;
  handed_to_driver: number;
  delivered: number;
  cancelled: number;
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
  dispute?: { status?: string; reason?: string; openedAt?: string };
  disputeStatus?: string;
};

const FILTERS = [
  { id: "all", label: "All orders" },
  { id: "active", label: "In progress" },
  { id: "pending_payment", label: "Payment pending" },
  { id: "handed_to_driver", label: "In transit" },
  { id: "delivered", label: "Delivered" },
  { id: "cancelled", label: "Cancelled" }
] as const;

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
  const [message, setMessage] = useState("");
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [query, setQuery] = useState("");
  const [filter, setFilter] = useState<string>("all");
  const [currentPage, setCurrentPage] = useState(1);
  const [pagination, setPagination] = useState<OrderPagination>({
    page: 1, pageSize: 10, totalItems: 0, totalPages: 0,
    hasPreviousPage: false, hasNextPage: false
  });
  const [counts, setCounts] = useState<OrderCounts>({
    all: 0, active: 0, pending_payment: 0, handed_to_driver: 0, delivered: 0, cancelled: 0
  });
  const [expanded, setExpanded] = useState<Record<string, boolean>>({});
  const [receiptOrderId, setReceiptOrderId] = useState("");
  const [copied, setCopied] = useState("");
  const [ratings, setRatings] = useState<Record<string, { seller?: number; platform?: number }>>({});
  const [reviewNotes, setReviewNotes] = useState<Record<string, string>>({});
  const [disputeDrafts, setDisputeDrafts] = useState<Record<string, { reason: string; description: string }>>({});
  const [disputeBusy, setDisputeBusy] = useState("");

  const load = useCallback(async (pageNumber: number, silent = false) => {
    if (silent) setRefreshing(true);
    else setLoading(true);
    setMessage("");
    try {
      const params = new URLSearchParams({
        page: String(pageNumber),
        pageSize: "10",
        filter,
        q: query.trim()
      });
      const response = await fetch(`/api/orders?${params.toString()}`, { cache: "no-store" });
      const data = await response.json().catch(() => ({}));
      if (!response.ok) {
        setMessage(data.error || "Please sign in to view your orders.");
        setOrders([]);
        return;
      }
      setOrders(Array.isArray(data.items) ? data.items : []);
      if (data.pagination) setPagination(data.pagination as OrderPagination);
      if (data.counts) setCounts(data.counts as OrderCounts);
    } catch {
      setMessage("Orders could not be loaded. Check your connection and try again.");
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, [filter, query]);

  useEffect(() => {
    setCurrentPage(1);
  }, [filter, query]);

  useEffect(() => {
    let active = true;
    async function requireAuthenticatedAccount() {
      try {
        const response = await fetch("/api/auth/me", { cache: "no-store", credentials: "same-origin" });
        const data = await response.json().catch(() => ({}));
        if (!response.ok || data?.authenticated !== true) {
          window.location.replace("/account?returnTo=%2Forders&authReason=orders");
          return;
        }
        if (active) void load(currentPage);
      } catch {
        window.location.replace("/account?returnTo=%2Forders&authReason=orders");
      }
    }
    void requireAuthenticatedAccount();
    return () => { active = false; };
  }, [currentPage, load]);

  const visibleOrders = orders;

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
    setMessage(type === "seller" ? "Vendor rating saved. You can now rate Kejetia Online Mall." : "Thank you. Your platform rating has been saved.");
    await load(currentPage, true);
  }

  async function cancel(id: string) {
    if (!window.confirm("Cancel this order? This action cannot be undone.")) return;
    setMessage("");
    const response = await fetch(`/api/orders/${id}/cancel`, { method: "POST" });
    const data = await response.json().catch(() => ({}));
    if (!response.ok) { setMessage(data.error || "Unable to cancel this order."); return; }
    setMessage("Order cancelled.");
    await load(currentPage, true);
  }

  async function submitDispute(orderId: string) {
    const draft = disputeDrafts[orderId];
    if (!draft?.reason) { setMessage("Choose a reason for the dispute."); return; }
    if ((draft.description || "").trim().length < 20) { setMessage("Describe the issue in at least 20 characters."); return; }
    setDisputeBusy(orderId);
    setMessage("");
    try {
      const response = await fetch(`/api/orders/${orderId}/dispute`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(draft)
      });
      const data = await response.json().catch(() => ({}));
      if (!response.ok) { setMessage(data.error || "Unable to open a dispute."); return; }
      setMessage("Dispute opened. Vendor payout eligibility is paused while the case is reviewed.");
      setDisputeDrafts((current) => ({ ...current, [orderId]: { reason: "", description: "" } }));
      await load(currentPage, true);
    } catch {
      setMessage("The dispute could not be submitted. Check your connection and retry.");
    } finally {
      setDisputeBusy("");
    }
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
        <Link className="back-link" href="/"><ArrowLeft size={16} /> Kejetia Online Mall</Link>

        <section className="tracking-hero">
          <div className="tracking-hero-copy">
            <span className="section-kicker">YOUR PURCHASES · LIVE ORDER CENTRE</span>
            <h1>Every order, <em>in view.</em></h1>
            <p>Review marketplace order records and delivery updates. For purchases arranged directly with a vendor, use Direct-deal history; Kejetia does not collect payment for those deals.</p>
            <div className="tracking-hero-assurances">
              <span><ShieldCheck size={15} /> Private to your account</span>
              <span><RefreshCcw size={15} /> Updates from vendors</span>
            </div>
            <Link className="button button-primary" href="/direct-deals" style={{ marginTop: 18 }}>Direct-deal history &amp; retrieval</Link>
          </div>
          <div className="tracking-hero-art" aria-hidden="true">
            <div className="tracking-orbit tracking-orbit-one" />
            <div className="tracking-orbit tracking-orbit-two" />
            <div className="tracking-package-icon"><PackageCheck size={48} strokeWidth={1.4} /></div>
            <span className="tracking-float tracking-float-top"><CheckCircle2 size={16} /> Order status</span>
            <span className="tracking-float tracking-float-bottom"><Truck size={16} /> Delivery updates</span>
          </div>
        </section>

        <section className="tracking-summary" aria-label="Order summary">
          <div><span className="tracking-summary-icon"><Package size={18} /></span><small>Total orders</small><strong>{counts.all}</strong></div>
          <div><span className="tracking-summary-icon"><Clock3 size={18} /></span><small>In progress</small><strong>{counts.active}</strong></div>
          <div><span className="tracking-summary-icon"><Truck size={18} /></span><small>In transit</small><strong>{counts.handed_to_driver}</strong></div>
          <div><span className="tracking-summary-icon"><CheckCircle2 size={18} /></span><small>Delivered</small><strong>{counts.delivered}</strong></div>
        </section>

        <section className="tracking-toolbar" aria-label="Search and filter orders">
          <label className="tracking-search"><Search size={18} /><input value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Search order number, product, driver or location" aria-label="Search orders" /><kbd>⌕</kbd></label>
          <button type="button" className="button button-soft tracking-refresh" onClick={() => void load(currentPage, true)} disabled={refreshing}>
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
          orders.length === 0 ? <div className="empty-large tracking-empty"><PackageCheck size={42} /><h2>No orders yet</h2><p>Marketplace order records appear here when available. For purchases arranged directly with a vendor, open Direct-deal history.</p><Link href="/" className="button button-primary">Explore the marketplace</Link></div> :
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
                  <div className="receipt-branding"><strong>Kejetia Online Mall</strong><span>RECEIPT</span></div>
                  <header className="tracking-order-header">
                    <div className="tracking-order-ident">
                      <span className={`tracking-status-pill ${statusTone(delivery?.status || order.status)}`}><span />{labelStatus(delivery?.status || order.status)}</span>
                      <h2>Order #{orderCode}</h2>
                      <p>Placed {new Date(order.createdAt).toLocaleString("en-GH", { dateStyle: "medium", timeStyle: "short" })} <span>·</span> {totalItems} item{totalItems === 1 ? "" : "s"}</p>
                    </div>
                    <div className="tracking-order-total"><small>Order total</small><strong>{money(order.total, order.currency)}</strong><button type="button" onClick={() => void copyTracking(order._id)} className="tracking-copy"><Copy size={13} />{copied === order._id ? "Copied" : "Copy order ID"}</button></div>
                  </header>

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
                          {item.image ? <Image src={item.image} alt="" width={96} height={96} unoptimized /> : <span className="tracking-item-placeholder"><Package size={20} /></span>}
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

                  {order.payment?.status === "paid" && !cancelled && (
                    <section className="tracking-dispute" aria-label="Order dispute">
                      {["open", "pending", "under_review", "escalated"].includes(String(order.dispute?.status || order.disputeStatus || "").toLowerCase()) ? (
                        <div className="tracking-dispute-open">
                          <strong>Dispute in progress</strong>
                          <p>This order is under review. Vendor payout eligibility is paused while the case remains active.</p>
                          <small>Case reason: {labelStatus(order.dispute?.reason)}</small>
                        </div>
                      ) : (
                        <details className="tracking-dispute-details">
                          <summary>Report a problem with this order</summary>
                          <p>If something is wrong, open a case so Kejetia Online Mall can review it before vendor settlement.</p>
                          <label>Reason
                            <select value={disputeDrafts[order._id]?.reason || ""} onChange={(event) => setDisputeDrafts((current) => ({ ...current, [order._id]: { reason: event.target.value, description: current[order._id]?.description || "" } }))}>
                              <option value="">Select a reason</option>
                              <option value="item_not_received">Item not received</option>
                              <option value="damaged_or_defective">Damaged or defective item</option>
                              <option value="wrong_item">Wrong item received</option>
                              <option value="seller_issue">Vendor or delivery issue</option>
                              <option value="payment_or_refund">Payment or refund issue</option>
                              <option value="other">Other</option>
                            </select>
                          </label>
                          <label>Describe the issue
                            <textarea value={disputeDrafts[order._id]?.description || ""} onChange={(event) => setDisputeDrafts((current) => ({ ...current, [order._id]: { reason: current[order._id]?.reason || "", description: event.target.value.slice(0, 2000) } }))} minLength={20} maxLength={2000} rows={3} placeholder="Explain what happened (20–2,000 characters)." />
                          </label>
                          <button type="button" className="button button-soft" disabled={disputeBusy === order._id} onClick={() => void submitDispute(order._id)}>{disputeBusy === order._id ? "Opening case…" : "Open a dispute"}</button>
                        </details>
                      )}
                    </section>
                  )}

                  {delivery?.status === "delivered" && <div className="tracking-review">
                    <div><strong>How was your experience?</strong><p>Rate the vendor first, then share your experience with Kejetia Online Mall.</p></div>
                    <label>Optional review<textarea value={reviewNotes[order._id] || ""} onChange={(event) => setReviewNotes((old) => ({ ...old, [order._id]: event.target.value.slice(0, 500) }))} maxLength={500} rows={2} placeholder="Share a brief note about your order." /></label>
                    <div className="tracking-rating-group"><span>Seller</span>{[1, 2, 3, 4, 5].map((number) => <button type="button" key={`seller-${number}`} aria-pressed={ratings[order._id]?.seller === number} className={ratings[order._id]?.seller === number ? "tracking-star selected" : "tracking-star"} onClick={() => setRatings((old) => ({ ...old, [order._id]: { ...old[order._id], seller: number } }))}>{number}★</button>)}<button className="button button-primary" type="button" onClick={() => void submitRating(order._id, "seller")}>Submit</button></div>
                    <div className="tracking-rating-group"><span>Platform</span>{[1, 2, 3, 4, 5].map((number) => <button type="button" key={`platform-${number}`} disabled={!order.reviews?.seller} aria-pressed={ratings[order._id]?.platform === number} className={ratings[order._id]?.platform === number ? "tracking-star selected" : "tracking-star"} onClick={() => setRatings((old) => ({ ...old, [order._id]: { ...old[order._id], platform: number } }))}>{number}★</button>)}<button className="button button-primary" type="button" disabled={!order.reviews?.seller} onClick={() => void submitRating(order._id, "platform")}>Submit</button></div>
                  </div>}
                </article>
              );
            })}
          </div>}


        {!loading && pagination.totalItems > 0 && <nav className="tracking-pagination" aria-label="Order history pages">
          <span>Showing {((pagination.page - 1) * pagination.pageSize) + 1}–{Math.min(pagination.page * pagination.pageSize, pagination.totalItems)} of {pagination.totalItems} orders</span>
          <div>
            <button type="button" className="button button-soft" disabled={!pagination.hasPreviousPage || loading} onClick={() => setCurrentPage((current) => Math.max(1, current - 1))}>Previous</button>
            <span>Page {pagination.page} of {Math.max(1, pagination.totalPages)}</span>
            <button type="button" className="button button-soft" disabled={!pagination.hasNextPage || loading} onClick={() => setCurrentPage((current) => current + 1)}>Next</button>
          </div>
        </nav>}
        {message && <div className="form-message" role="status">{message}</div>}
        <p className="tracking-privacy-note"><ShieldCheck size={14} /> Order and delivery details are visible only to the signed-in buyer and authorised marketplace participants.</p>
      </div>
    </main>
  );
}
