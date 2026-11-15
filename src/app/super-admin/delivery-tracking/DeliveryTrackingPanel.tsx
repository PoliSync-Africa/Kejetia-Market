"use client";

import AdminWorkspaceBrand from "@/components/AdminWorkspaceBrand";
import Link from "next/link";
import { useEffect, useState } from "react";
import { AlertTriangle, ArrowLeft, CalendarClock, CheckCircle2, ChevronDown, ChevronUp, Clock3, MapPin, PackageCheck, RefreshCw, Search, ShieldCheck, Truck } from "lucide-react";

type SellerTracking = {
  sellerId: string;
  sellerName: string;
  itemNames: string[];
  status: string;
  senderName: string;
  senderPhone: string;
  vehicle: string;
  deliveryTime: string;
  from: string;
  to: string;
  note: string;
  updatedAt: string | null;
  updatedBy: string;
  latestEvent: string;
};
type DeliveryEvent = {
  event: string;
  status: string;
  sellerId: string;
  sellerName: string;
  senderName: string;
  senderPhone: string;
  vehicle: string;
  deliveryTime: string;
  from: string;
  to: string;
  note: string;
  updatedBy: string;
  createdAt: string | null;
};
type TrackingOrder = {
  id: string;
  orderStatus: string;
  createdAt: string | null;
  updatedAt: string | null;
  paymentStatus: string;
  paymentReference: string;
  itemCount: number;
  items: Array<{ name: string; quantity: number; sellerName: string }>;
  total: number | null;
  currency: string;
  deliveryStatus: string;
  deliveryTracking: {
    status: string;
    senderName: string;
    senderPhone: string;
    vehicle: string;
    deliveryTime: string;
    from: string;
    to: string;
    note: string;
    updatedAt: string | null;
    updatedBy: string;
  };
  sellers: SellerTracking[];
  history: DeliveryEvent[];
  buyer: {
    name: string;
    phone: string;
    addressLine1: string;
    addressLine2: string;
    city: string;
    region: string;
    country: string;
  };
  flags: {
    hasTracking: boolean;
    hasDispute: boolean;
    deliveryOnUnpaidOrder: boolean;
    terminalWithDeliveryActivity: boolean;
    needsReview: boolean;
  };
};
type Payload = {
  items: TrackingOrder[];
  counts: {
    all: number;
    pendingDelivery: number;
    inTransit: number;
    delivered: number;
    notRecorded: number;
    needsReview: number;
  };
  pagination: {
    page: number;
    pageSize: number;
    totalItems: number;
    totalPages: number;
    hasPreviousPage: boolean;
    hasNextPage: boolean;
  };
};

const FILTER_OPTIONS = [
  { value: "all", label: "All delivery records" },
  { value: "not_recorded", label: "Tracking not recorded" },
  { value: "pending_delivery", label: "Awaiting handover" },
  { value: "in_transit", label: "In transit" },
  { value: "delivered", label: "Delivered shipments" },
  { value: "needs_review", label: "Needs review" }
];

const statusLabel = (status: string) => ({
  not_recorded: "Not recorded",
  pending_delivery: "Awaiting handover",
  handed_to_driver: "Handed to driver",
  partially_fulfilled: "Partially fulfilled",
  out_for_delivery: "Out for delivery",
  shipped: "Shipped",
  delivered: "Delivered",
  processing: "Processing",
  paid: "Paid",
  pending_payment: "Payment pending",
  cancelled: "Cancelled",
  refunded: "Refunded"
}[status] || status.replaceAll("_", " "));

function formatDate(value: string | null | undefined) {
  if (!value) return "Not available";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "Not available";
  return new Intl.DateTimeFormat("en-GH", { dateStyle: "medium", timeStyle: "short" }).format(date);
}

function latestUpdate(order: TrackingOrder) {
  const timestamps = [
    order.deliveryTracking.updatedAt,
    ...order.sellers.map((seller) => seller.updatedAt),
    ...order.history.map((event) => event.createdAt)
  ].filter((value): value is string => Boolean(value));
  return timestamps.sort((a, b) => new Date(b).getTime() - new Date(a).getTime())[0] || null;
}

function statusPillStyle(status: string): React.CSSProperties {
  const color = status === "delivered"
    ? { background: "#dcfce7", color: "#166534", borderColor: "#86efac" }
    : status === "handed_to_driver" || status === "partially_fulfilled" || status === "out_for_delivery" || status === "shipped"
      ? { background: "#dbeafe", color: "#1d4ed8", borderColor: "#93c5fd" }
      : status === "not_recorded"
        ? { background: "#fff7ed", color: "#9a3412", borderColor: "#fdba74" }
        : { background: "var(--surface-secondary, #f4f4f5)", color: "var(--foreground, #27272a)", borderColor: "var(--border, #d4d4d8)" };
  return { display: "inline-flex", alignItems: "center", border: "1px solid", borderRadius: 999, padding: "5px 9px", fontSize: 12, fontWeight: 700, whiteSpace: "nowrap", ...color };
}

const cellStyle: React.CSSProperties = { padding: "13px 12px", borderTop: "1px solid var(--border, #e4e4e7)", verticalAlign: "top" };
const smallMuted: React.CSSProperties = { color: "var(--muted-foreground, #71717a)", fontSize: 12, lineHeight: 1.5 };

export default function DeliveryTrackingPanel() {
  const [data, setData] = useState<Payload | null>(null);
  const [message, setMessage] = useState("Loading delivery records…");
  const [status, setStatus] = useState("all");
  const [query, setQuery] = useState("");
  const [appliedQuery, setAppliedQuery] = useState("");
  const [page, setPage] = useState(1);
  const [refreshKey, setRefreshKey] = useState(0);
  const [expanded, setExpanded] = useState<Record<string, boolean>>({});

  useEffect(() => {
    const controller = new AbortController();
    const params = new URLSearchParams({ page: String(page), pageSize: "25", status });
    if (appliedQuery) params.set("q", appliedQuery);
    setMessage("Loading delivery records…");
    fetch("/api/super-admin/delivery-tracking?" + params.toString(), {
      cache: "no-store",
      signal: controller.signal
    }).then(async (response) => {
      const payload = await response.json();
      if (!response.ok) throw new Error(payload.error || "Unable to load delivery records.");
      setData(payload);
      setMessage("");
    }).catch((error: unknown) => {
      if (controller.signal.aborted) return;
      setData(null);
      setMessage(error instanceof Error ? error.message : "Unable to load delivery records.");
    });
    return () => controller.abort();
  }, [status, appliedQuery, page, refreshKey]);

  const applySearch = (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setPage(1);
    setAppliedQuery(query.trim());
  };
  const selectStatus = (value: string) => {
    setPage(1);
    setStatus(value);
  };
  const clearSearch = () => {
    setQuery("");
    setAppliedQuery("");
    setPage(1);
  };
  const toggleExpanded = (id: string) => setExpanded((current) => ({ ...current, [id]: !current[id] }));
  const money = (value: number | null, currency: string) => value === null || currency !== "GHS"
    ? "—"
    : new Intl.NumberFormat("en-GH", { style: "currency", currency: "GHS" }).format(value);

  return <main className="app-page"><div className="app-shell">
    <AdminWorkspaceBrand />
    <Link href="/super-admin" className="back-link"><ArrowLeft size={16} /> Super Admin dashboard</Link>

    <header className="page-title" style={{ display: "flex", flexWrap: "wrap", justifyContent: "space-between", gap: 18, alignItems: "flex-start" }}>
      <div>
        <span className="section-kicker">SUPER ADMIN / OPERATIONS / DELIVERY</span>
        <h1 style={{ marginBottom: 8 }}>Delivery tracking & records</h1>
        <p style={{ maxWidth: 760 }}>Central view of shipment status, seller-specific tracking, handovers and delivery history. Records are read-only to protect the audit trail; exceptions are flagged for investigation.</p>
      </div>
      <span className="account-role"><ShieldCheck size={15} /> Recent MFA verified</span>
    </header>

    <section aria-label="Delivery records summary" className="metric-grid" style={{ marginBottom: 18 }}>
      <div className="metric-card"><span>Orders in scope</span><strong>{data?.counts.all ?? "—"}</strong><small style={smallMuted}>Active orders and orders with tracking history</small></div>
      <div className="metric-card"><span>Awaiting handover</span><strong>{data?.counts.pendingDelivery ?? "—"}</strong><small style={smallMuted}>Seller has not completed dispatch</small></div>
      <div className="metric-card"><span>In transit</span><strong>{data?.counts.inTransit ?? "—"}</strong><small style={smallMuted}>Driver handover or route in progress</small></div>
      <div className="metric-card"><span>Tracking missing</span><strong>{data?.counts.notRecorded ?? "—"}</strong><small style={smallMuted}>Eligible orders with no tracking event</small></div>
      <div className="metric-card"><span>Needs review</span><strong style={data?.counts.needsReview ? { color: "#b91c1c" } : undefined}>{data?.counts.needsReview ?? "—"}</strong><small style={smallMuted}>Disputes or inconsistent delivery records</small></div>
      <div className="metric-card"><span>Delivered shipments</span><strong>{data?.counts.delivered ?? "—"}</strong><small style={smallMuted}>Orders with delivered status or shipment record</small></div>
    </section>

    <section className="dashboard-card" style={{ marginBottom: 18, padding: 16 }}>
      <form onSubmit={applySearch} style={{ display: "flex", alignItems: "center", flexWrap: "wrap", gap: 10 }}>
        <label style={{ display: "flex", alignItems: "center", gap: 8, flex: "1 1 280px", minWidth: 220 }}>
          <Search size={17} aria-hidden="true" />
          <input aria-label="Search delivery records" name="delivery-search" value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Order ID, driver, vehicle, seller, town or tracking note" style={{ width: "100%", minWidth: 0 }} />
        </label>
        <label style={{ display: "flex", alignItems: "center", gap: 8 }}>
          <span style={smallMuted}>Status</span>
          <select aria-label="Filter delivery records" name="delivery-status" value={status} onChange={(event) => selectStatus(event.target.value)}>
            {FILTER_OPTIONS.map((option) => <option key={option.value} value={option.value}>{option.label}</option>)}
          </select>
        </label>
        <button type="submit"><Search size={15} /> Search</button>
        <button type="button" onClick={clearSearch}>Clear</button>
        <button type="button" onClick={() => setRefreshKey((value) => value + 1)} aria-label="Refresh delivery records"><RefreshCw size={15} /> Refresh</button>
      </form>
    </section>

    {message && <div className="form-message" role="status">{message}</div>}

    {data && <>
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: 10, margin: "14px 0" }}>
        <p style={{ margin: 0, ...smallMuted }}>Showing {data.items.length ? (data.pagination.page - 1) * data.pagination.pageSize + 1 : 0}–{(data.pagination.page - 1) * data.pagination.pageSize + data.items.length} of {data.pagination.totalItems} matching orders</p>
        <p style={{ margin: 0, ...smallMuted }}>Search results update only after you select Search.</p>
      </div>
      <div className="dashboard-card" style={{ overflowX: "auto" }}>
        <table style={{ width: "100%", borderCollapse: "collapse", minWidth: 1040 }}>
          <thead><tr>{["Order / destination", "Delivery state", "Shipment records", "Last update", "Order checks", "Records"].map((label) => <th key={label} scope="col" style={{ textAlign: "left", padding: "12px", fontSize: 12, textTransform: "uppercase", letterSpacing: ".04em", color: "var(--muted-foreground, #71717a)" }}>{label}</th>)}</tr></thead>
          <tbody>{data.items.map((order) => {
            const lastUpdated = latestUpdate(order);
            const riskLabel = order.flags.needsReview
              ? "Needs review"
              : !order.flags.hasTracking && order.paymentStatus === "paid"
                ? "Tracking missing"
                : "No alert";
            return <tbody key={order.id} style={{ display: "contents" }}>
              <tr>
                <td style={cellStyle}>
                  <strong style={{ display: "block" }}>#{order.id.slice(-10).toUpperCase()}</strong>
                  <span style={smallMuted}>{statusLabel(order.orderStatus)} · {order.itemCount} item(s)</span>
                  <div style={{ marginTop: 6, display: "flex", alignItems: "center", gap: 5, fontSize: 13 }}><MapPin size={13} /> {order.buyer.city || "Town not recorded"}{order.buyer.region ? ", " + order.buyer.region : ""}</div>
                </td>
                <td style={cellStyle}><span style={statusPillStyle(order.deliveryStatus)}>{statusLabel(order.deliveryStatus)}</span><div style={{ marginTop: 6, ...smallMuted }}>Payment: {statusLabel(order.paymentStatus)}</div></td>
                <td style={cellStyle}>
                  <strong>{order.sellers.length} seller shipment(s)</strong>
                  <div style={{ ...smallMuted, marginTop: 4 }}>{order.sellers.filter((seller) => seller.status !== "not_recorded").length} with tracking status recorded</div>
                  <div style={smallMuted}>Order total: {money(order.total, order.currency)}</div>
                </td>
                <td style={cellStyle}>
                  <span>{formatDate(lastUpdated)}</span>
                  <div style={smallMuted}>{order.history.length} event(s) in recent history</div>
                </td>
                <td style={cellStyle}>
                  <span style={{ display: "inline-flex", alignItems: "center", gap: 6, color: order.flags.needsReview || riskLabel === "Tracking missing" ? "#b91c1c" : "var(--muted-foreground, #71717a)", fontWeight: order.flags.needsReview || riskLabel === "Tracking missing" ? 700 : 500, fontSize: 13 }}>
                    {order.flags.needsReview || riskLabel === "Tracking missing" ? <AlertTriangle size={15} /> : <CheckCircle2 size={15} />}
                    {riskLabel}
                  </span>
                  {order.flags.hasDispute && <div style={smallMuted}>Active/recorded dispute</div>}
                  {order.flags.deliveryOnUnpaidOrder && <div style={smallMuted}>Delivery recorded before paid status</div>}
                  {order.flags.terminalWithDeliveryActivity && <div style={smallMuted}>Terminal order has delivery activity</div>}
                </td>
                <td style={cellStyle}>
                  <button type="button" onClick={() => toggleExpanded(order.id)} aria-expanded={Boolean(expanded[order.id])} aria-controls={"tracking-details-" + order.id}>
                    {expanded[order.id] ? <ChevronUp size={15} /> : <ChevronDown size={15} />}
                    {expanded[order.id] ? "Hide details" : "View records"}
                  </button>
                </td>
              </tr>
              {expanded[order.id] && <tr id={"tracking-details-" + order.id}>
                <td colSpan={6} style={{ padding: 16, borderTop: "1px solid var(--border, #e4e4e7)", background: "var(--surface-secondary, #fafafa)" }}>
                  <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(min(100%, 260px), 1fr))", gap: 12, marginBottom: 18 }}>
                    <section style={{ border: "1px solid var(--border, #e4e4e7)", background: "var(--background, #fff)", borderRadius: 12, padding: 14 }}>
                      <h3 style={{ margin: "0 0 9px", display: "flex", alignItems: "center", gap: 7 }}><MapPin size={16} /> Delivery destination</h3>
                      <strong>{order.buyer.name || "Recipient not recorded"}</strong>
                      <p style={{ margin: "4px 0", ...smallMuted }}>{order.buyer.phone || "Phone not recorded"}</p>
                      <p style={{ margin: "4px 0", fontSize: 13 }}>{[order.buyer.addressLine1, order.buyer.addressLine2, order.buyer.city, order.buyer.region, order.buyer.country].filter(Boolean).join(", ") || "No delivery address recorded"}</p>
                    </section>
                    <section style={{ border: "1px solid var(--border, #e4e4e7)", background: "var(--background, #fff)", borderRadius: 12, padding: 14 }}>
                      <h3 style={{ margin: "0 0 9px", display: "flex", alignItems: "center", gap: 7 }}><PackageCheck size={16} /> Order and payment record</h3>
                      <p style={{ margin: "4px 0", fontSize: 13 }}>Order ID: <code>{order.id}</code></p>
                      <p style={{ margin: "4px 0", fontSize: 13 }}>Created: {formatDate(order.createdAt)}</p>
                      <p style={{ margin: "4px 0", fontSize: 13 }}>Updated: {formatDate(order.updatedAt)}</p>
                      <p style={{ margin: "4px 0", fontSize: 13 }}>Payment reference: {order.paymentReference || "Not available"}</p>
                      <p style={{ margin: "4px 0", fontSize: 13 }}>Total: {money(order.total, order.currency)}</p>
                    </section>
                  </div>

                  <section style={{ marginBottom: 18 }}>
                    <h3 style={{ display: "flex", alignItems: "center", gap: 7, margin: "0 0 10px" }}><Truck size={17} /> Seller shipment records</h3>
                    {order.sellers.length === 0 && <p style={smallMuted}>No seller-specific shipment record has been created.</p>}
                    <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(min(100%, 260px), 1fr))", gap: 12 }}>
                      {order.sellers.map((seller) => <article key={seller.sellerId} style={{ border: "1px solid var(--border, #e4e4e7)", background: "var(--background, #fff)", borderRadius: 12, padding: 14 }}>
                        <div style={{ display: "flex", alignItems: "flex-start", justifyContent: "space-between", gap: 8 }}>
                          <div><strong>{seller.sellerName}</strong><div style={smallMuted}>{seller.itemNames.length ? seller.itemNames.join(", ") : "Shipment items not recorded"}</div></div>
                          <span style={statusPillStyle(seller.status)}>{statusLabel(seller.status)}</span>
                        </div>
                        <div style={{ borderTop: "1px solid var(--border, #e4e4e7)", marginTop: 10, paddingTop: 9, fontSize: 13, lineHeight: 1.7 }}>
                          <p style={{ margin: 0 }}>Driver / rider: {seller.senderName || "Not recorded"}</p>
                          <p style={{ margin: 0 }}>Driver phone: {seller.senderPhone || "Not recorded"}</p>
                          <p style={{ margin: 0 }}>Vehicle registration: {seller.vehicle || "Not recorded"}</p>
                          <p style={{ margin: 0 }}>From: {seller.from || "Not recorded"}</p>
                          <p style={{ margin: 0 }}>To: {seller.to || "Not recorded"}</p>
                          <p style={{ margin: 0 }}>Expected delivery: {seller.deliveryTime || "Not recorded"}</p>
                          <p style={{ margin: 0 }}>Last update: {formatDate(seller.updatedAt)}</p>
                          {seller.note && <p style={{ margin: "5px 0 0" }}>Latest note: {seller.note}</p>}
                        </div>
                      </article>)}
                    </div>
                  </section>

                  <section>
                    <h3 style={{ display: "flex", alignItems: "center", gap: 7, margin: "0 0 10px" }}><CalendarClock size={17} /> Delivery event history</h3>
                    {order.history.length === 0
                      ? <p style={smallMuted}>No timestamped delivery events are available. This may be a legacy order or one that has not been handed over.</p>
                      : <ol style={{ padding: 0, margin: 0, listStyle: "none", display: "grid", gap: 10 }}>
                        {order.history.map((event, index) => <li key={event.createdAt + "-" + event.sellerId + "-" + index} style={{ display: "grid", gridTemplateColumns: "22px minmax(0, 1fr)", gap: 10 }}>
                          <span style={{ width: 22, height: 22, display: "grid", placeItems: "center", background: "var(--surface, #fff)", border: "1px solid var(--border, #d4d4d8)", borderRadius: "50%" }}>{event.status === "delivered" ? <PackageCheck size={12} /> : <Clock3 size={12} />}</span>
                          <div style={{ border: "1px solid var(--border, #e4e4e7)", background: "var(--background, #fff)", borderRadius: 10, padding: 11 }}>
                            <div style={{ display: "flex", flexWrap: "wrap", alignItems: "center", justifyContent: "space-between", gap: 8 }}>
                              <strong>{statusLabel(event.event || event.status || "tracking_update")}</strong>
                              <span style={smallMuted}>{formatDate(event.createdAt)}</span>
                            </div>
                            <p style={{ margin: "4px 0", fontSize: 13 }}>Seller: {event.sellerName || "Not identified"}{event.senderName ? " · Driver: " + event.senderName : ""}{event.vehicle ? " · Vehicle: " + event.vehicle : ""}</p>
                            {(event.from || event.to) && <p style={{ margin: "4px 0", fontSize: 13 }}>{event.from || "Origin not recorded"} → {event.to || "Destination not recorded"}</p>}
                            {event.senderPhone && <p style={{ margin: "4px 0", ...smallMuted }}>Driver phone: {event.senderPhone}</p>}
                            {event.note && <p style={{ margin: "4px 0", fontSize: 13 }}>Note: {event.note}</p>}
                            {event.deliveryTime && <p style={{ margin: "4px 0", ...smallMuted }}>Expected delivery: {event.deliveryTime}</p>}
                          </div>
                        </li>)}
                      </ol>}
                    <p style={{ ...smallMuted, marginTop: 12 }}>Latest 40 available history events are displayed for this order. Existing events are preserved; this screen does not invent or rewrite courier updates.</p>
                  </section>
                </td>
              </tr>}
            </tbody>;
          })}</tbody>
        </table>
        {data.items.length === 0 && !message && <p style={{ padding: 18 }}>No delivery records match the selected filters.</p>}
      </div>
      <nav aria-label="Delivery records pagination" style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 12, marginTop: 16 }}>
        <button type="button" disabled={!data.pagination.hasPreviousPage} onClick={() => setPage((value) => Math.max(1, value - 1))}><ArrowLeft size={15} /> Previous</button>
        <span style={smallMuted}>Page {data.pagination.page} of {Math.max(1, data.pagination.totalPages)}</span>
        <button type="button" disabled={!data.pagination.hasNextPage} onClick={() => setPage((value) => value + 1)}>Next <ArrowLeft size={15} style={{ transform: "rotate(180deg)" }} /></button>
      </nav>
    </>}
    <p style={{ ...smallMuted, marginTop: 20 }}>Delivery events are displayed as captured by the marketplace and sellers. “Delivered” is a recorded status, not independent proof of receipt. Review complaints against the event history and evidence before resolving disputes or allowing payouts.</p>
  </div></main>;
}
