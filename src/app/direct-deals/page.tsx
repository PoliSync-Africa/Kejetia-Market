"use client";

import { FormEvent, useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { ArrowLeft, KeyRound, PackageCheck, RefreshCw, ShieldCheck } from "lucide-react";

type Deal = {
  _id: string;
  productDescription: string;
  quantity: number;
  agreedPrice: number;
  currency: string;
  sellerName?: string;
  status: string;
  destinationTown?: string;
  destinationAddress?: string;
  deliveryPersonName?: string;
  deliveryPersonPhone?: string;
  createdAt?: string;
  updatedAt?: string;
  codeExpiresAt?: string;
};

export default function DirectDealsPage() {
  const [items, setItems] = useState<Deal[]>([]);
  const [code, setCode] = useState("");
  const [message, setMessage] = useState("");
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [retrieved, setRetrieved] = useState<Deal | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setMessage("");
    try {
      const auth = await fetch("/api/auth/me", { cache: "no-store" });
      const authData = await auth.json().catch(() => ({}));
      if (!auth.ok || authData.authenticated !== true) {
        window.location.replace("/account?returnTo=%2Fdirect-deals&authReason=orders");
        return;
      }
      if (authData.user?.role !== "buyer") {
        setMessage("This page is for buyer accounts. Vendors can manage deals from the vendor workspace.");
        setItems([]);
        return;
      }
      const response = await fetch("/api/direct-deals", { cache: "no-store" });
      const data = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(data.error || "Unable to load your direct-deal history.");
      setItems(Array.isArray(data.items) ? data.items : []);
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "Your direct deals could not be loaded.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { void load(); }, [load]);

  async function retrieve(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setBusy(true);
    setMessage("");
    setRetrieved(null);
    try {
      const response = await fetch("/api/direct-deals/retrieve", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ code })
      });
      const data = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(data.error || "We could not retrieve that order.");
      setRetrieved(data.item);
      setCode("");
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "We could not retrieve that order.");
    } finally {
      setBusy(false);
    }
  }

  const money = (amount: number, currency: string) => new Intl.NumberFormat("en-GH", { style: "currency", currency: currency || "GHS" }).format(amount || 0);
  const statusLabel = (status: string) => status.replaceAll("_", " ").replace(/\b\w/g, letter => letter.toUpperCase());

  return <main className="app-page direct-deals-page">
    <div className="app-shell">
      <Link className="back-link" href="/orders"><ArrowLeft size={16} /> Order history</Link>
      <header className="direct-deals-hero">
        <span className="section-kicker">PRIVATE TO YOUR ACCOUNT</span>
        <h1>Direct deals, <em>kept in view.</em></h1>
        <p>Keep track of purchases you arranged directly with a vendor. Kejetia does not collect payment or provide checkout for these deals.</p>
        <div className="direct-deals-assurances"><span><ShieldCheck size={16} /> Account ownership checked</span><span><PackageCheck size={16} /> History and outstanding deals</span></div>
      </header>

      <section className="direct-deals-panel" aria-labelledby="retrieve-deal-heading">
        <div className="direct-deals-panel-heading"><KeyRound size={20} /><div><h2 id="retrieve-deal-heading">Retrieve an outstanding deal</h2><p>Enter the six-digit code supplied by your vendor. You must be signed in to the buyer account linked to the deal.</p></div></div>
        <form className="direct-deals-retrieve-form" onSubmit={retrieve}>
          <label htmlFor="direct-deal-code">Six-digit retrieval code</label>
          <div className="direct-deals-code-row">
            <input id="direct-deal-code" name="code" inputMode="numeric" autoComplete="one-time-code" pattern="[0-9]{6}" maxLength={6} minLength={6} required value={code} onChange={event => setCode(event.target.value.replace(/\D/g, "").slice(0, 6))} placeholder="000000" aria-describedby="direct-deal-code-help" />
            <button className="button button-primary" type="submit" disabled={busy || code.length !== 6}>{busy ? "Checking…" : "Retrieve deal"}</button>
          </div>
          <small id="direct-deal-code-help">Codes expire after 30 days. Invalid or expired codes do not reveal whether a deal exists.</small>
        </form>
        {message && <p className="form-message" role="status">{message}</p>}
        {retrieved && <article className="direct-deal-result" aria-live="polite"><h3>Deal retrieved</h3><p><strong>{retrieved.productDescription}</strong> · Qty {retrieved.quantity}</p><p>Agreed amount: <strong>{money(retrieved.agreedPrice, retrieved.currency)}</strong></p><p>Vendor: {retrieved.sellerName || "Kejetia vendor"} · Status: {statusLabel(retrieved.status)}</p><p>Delivery to: {retrieved.destinationTown}, {retrieved.destinationAddress}</p><p>Delivery contact: {retrieved.deliveryPersonName} · {retrieved.deliveryPersonPhone}</p></article>}
      </section>

      <section className="direct-deals-history" aria-labelledby="direct-deals-history-heading">
        <div className="direct-deals-history-heading"><div><span className="section-kicker">YOUR RECORDS</span><h2 id="direct-deals-history-heading">Order history</h2></div><button className="button button-secondary" type="button" onClick={() => void load()} disabled={loading}><RefreshCw size={15} /> Refresh</button></div>
        {loading ? <p role="status">Loading your direct deals…</p> : items.length === 0 ? <div className="direct-deals-empty"><PackageCheck size={28} /><h3>No direct deals yet</h3><p>When a vendor records a deal linked to your verified account, it will appear here.</p></div> : <div className="direct-deals-list">{items.map(item => <article className="direct-deal-card" key={item._id}><div className="direct-deal-card-top"><div><h3>{item.productDescription}</h3><p>Vendor: {item.sellerName || "Kejetia vendor"} · Quantity {item.quantity}</p></div><span className={"direct-deal-status status-" + item.status}>{statusLabel(item.status)}</span></div><div className="direct-deal-card-details"><span><small>Agreed amount</small><strong>{money(item.agreedPrice, item.currency)}</strong></span><span><small>Destination</small><strong>{item.destinationTown || "Not provided"}</strong></span><span><small>Last updated</small><strong>{item.updatedAt ? new Date(item.updatedAt).toLocaleDateString() : "—"}</strong></span></div></article>)}</div>}
      </section>
    </div>
  </main>;
}
