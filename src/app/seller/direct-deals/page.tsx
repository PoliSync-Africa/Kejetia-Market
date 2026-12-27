"use client";

import { FormEvent, useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { ArrowLeft, CheckCircle2, Copy, KeyRound, PlusCircle, RefreshCw, ShieldCheck } from "lucide-react";

type Deal = { _id: string; productDescription: string; quantity: number; agreedPrice: number; currency: string; buyerId?: string; status: string; originTown?: string; destinationTown?: string; destinationAddress?: string; deliveryPersonName?: string; deliveryPersonPhone?: string; deliveryNotes?: string; updatedAt?: string; createdAt?: string };
type Draft = { buyerEmail: string; productDescription: string; quantity: string; agreedPrice: string; currency: "GHS"; deliveryPersonName: string; deliveryPersonPhone: string; originTown: string; destinationTown: string; destinationAddress: string; deliveryNotes: string };
const EMPTY: Draft = { buyerEmail: "", productDescription: "", quantity: "1", agreedPrice: "", currency: "GHS", deliveryPersonName: "", deliveryPersonPhone: "", originTown: "", destinationTown: "", destinationAddress: "", deliveryNotes: "" };

export default function SellerDirectDealsPage() {
  const [draft, setDraft] = useState<Draft>(EMPTY);
  const [items, setItems] = useState<Deal[]>([]);
  const [code, setCode] = useState("");
  const [codeExpiry, setCodeExpiry] = useState("");
  const [codeDealId, setCodeDealId] = useState("");
  const [reissuingDealId, setReissuingDealId] = useState("");
  const [message, setMessage] = useState("");
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [copyMessage, setCopyMessage] = useState("");
  const [lookupCode, setLookupCode] = useState("");
  const [lookupBusy, setLookupBusy] = useState(false);
  const [lookupMessage, setLookupMessage] = useState("");
  const [retrievedDeal, setRetrievedDeal] = useState<Deal | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const auth = await fetch("/api/auth/me", { cache: "no-store" });
      const authData = await auth.json().catch(() => ({}));
      if (!auth.ok || authData.authenticated !== true) {
        window.location.replace("/account?returnTo=%2Fseller%2Fdirect-deals&authReason=orders");
        return;
      }
      if (authData.user?.role !== "seller" || authData.user?.sellerStatus !== "approved") {
        setMessage("Only approved vendors can create and manage direct deals.");
        setItems([]);
        return;
      }
      const response = await fetch("/api/direct-deals", { cache: "no-store" });
      const data = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(data.error || "Unable to load your deals.");
      setItems(Array.isArray(data.items) ? data.items : []);
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "Unable to load your deals.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { void load(); }, [load]);

  function change<K extends keyof Draft>(key: K, value: Draft[K]) {
    setDraft(current => ({ ...current, [key]: value }));
  }

  async function createDeal(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setBusy(true);
    setMessage("");
    setCode("");
    setCodeExpiry("");
    setCodeDealId("");
    try {
      const response = await fetch("/api/direct-deals", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ ...draft, quantity: Number(draft.quantity), agreedPrice: Number(draft.agreedPrice) })
      });
      const data = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(data.error || "Unable to create the direct deal.");
      setCode(data.retrievalCode);
      setCodeExpiry(data.codeExpiresAt);
      setCodeDealId(String(data.item?.id || ""));
      setDraft(EMPTY);
      setMessage("Deal saved. Share the code privately. If you lose it, generate a replacement from deal history.");
      await load();
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "Unable to create the direct deal.");
    } finally {
      setBusy(false);
    }
  }

  async function retrieveDeal(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setLookupBusy(true);
    setLookupMessage("");
    setRetrievedDeal(null);
    try {
      const response = await fetch("/api/direct-deals/retrieve", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ code: lookupCode })
      });
      const data = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(data.error || "We could not retrieve that deal.");
      setRetrievedDeal(data.item as Deal);
      setLookupCode("");
      setLookupMessage("Deal retrieved. Only records belonging to your vendor account can be displayed.");
    } catch (error) {
      setLookupMessage(error instanceof Error ? error.message : "We could not retrieve that deal.");
    } finally {
      setLookupBusy(false);
    }
  }

  async function reissueCode(id: string) {
    setReissuingDealId(id);
    setMessage("");
    setCopyMessage("");
    try {
      const response = await fetch("/api/direct-deals/reissue-code", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id })
      });
      const data = await response.json().catch(() => ({}));
      if (!response.ok || typeof data.retrievalCode !== "string") {
        throw new Error(data.error || "Unable to generate a replacement code.");
      }
      setCode(data.retrievalCode);
      setCodeExpiry(data.codeExpiresAt);
      setCodeDealId(id);
      setMessage("Replacement code generated. The previous code is no longer valid; share this new code privately.");
      await load();
      window.scrollTo({ top: 0, behavior: "smooth" });
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "Unable to generate a replacement code.");
    } finally {
      setReissuingDealId("");
    }
  }

  async function updateStatus(id: string, status: string) {
    setMessage("");
    try {
      const response = await fetch("/api/direct-deals", { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ id, status }) });
      const data = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(data.error || "Unable to update deal status.");
      await load();
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "Unable to update deal status.");
    }
  }

  async function copyCode() {
    try {
      await navigator.clipboard.writeText(code);
      setCopyMessage("Code copied. Share it privately with the buyer.");
    } catch {
      setCopyMessage("Select and copy the code manually, then share it privately with the buyer.");
    }
  }

  const statusLabel = (status: string) => status.replaceAll("_", " ").replace(/\b\w/g, letter => letter.toUpperCase());
  const money = (amount: number, currency: string) => new Intl.NumberFormat("en-GH", { style: "currency", currency: currency || "GHS" }).format(amount || 0);

  return <main className="app-page direct-deals-page">
    <div className="app-shell">
      <Link className="back-link" href="/seller"><ArrowLeft size={16} /> Vendor workspace</Link>
      <header className="direct-deals-hero">
        <span className="section-kicker">APPROVED VENDOR WORKSPACE</span>
        <h1>Record a direct deal.</h1>
        <p>Record the terms agreed directly with a buyer. Kejetia does not collect payment, hold funds, or create a checkout order.</p>
        <div className="direct-deals-assurances"><span><ShieldCheck size={16} /> Vendor ownership checks</span><span><KeyRound size={16} /> Secure code recovery</span></div>
      </header>

      <section className="direct-deals-panel" aria-labelledby="vendor-retrieve-deal-heading">
        <div className="direct-deals-panel-heading"><KeyRound size={20} /><div><h2 id="vendor-retrieve-deal-heading">Retrieve an existing deal</h2><p>Enter the six-digit code to retrieve a deal recorded under your approved vendor account. The code is not a substitute for account ownership.</p></div></div>
        <form className="direct-deal-create-form" onSubmit={retrieveDeal}>
          <label htmlFor="vendor-direct-deal-code">Six-digit retrieval code<input id="vendor-direct-deal-code" name="code" inputMode="numeric" autoComplete="one-time-code" pattern="[0-9]{6}" minLength={6} maxLength={6} required value={lookupCode} onChange={event => setLookupCode(event.target.value.replace(/\D/g, "").slice(0, 6))} placeholder="000000" /></label>
          <button className="button button-primary" type="submit" disabled={lookupBusy || lookupCode.length !== 6}>{lookupBusy ? "Retrieving…" : "Retrieve deal"}</button>
        </form>
        {lookupMessage && <p className="form-message" role="status">{lookupMessage}</p>}
        {retrievedDeal && <article className="direct-deal-card" aria-live="polite">
          <div className="direct-deal-card-top"><div><h3>{retrievedDeal.productDescription}</h3><p>{retrievedDeal.originTown || "Origin not provided"} → {retrievedDeal.destinationTown || "Destination not provided"}</p></div><span className={"direct-deal-status status-" + retrievedDeal.status}>{statusLabel(retrievedDeal.status)}</span></div>
          <div className="direct-deal-card-details">
            <span><small>Agreed amount</small><strong>{money(retrievedDeal.agreedPrice, retrievedDeal.currency)}</strong></span>
            <span><small>Quantity</small><strong>{retrievedDeal.quantity}</strong></span>
            <span><small>Delivery person</small><strong>{retrievedDeal.deliveryPersonName || "Not provided"}</strong></span>
            <span><small>Delivery phone</small><strong>{retrievedDeal.deliveryPersonPhone || "Not provided"}</strong></span>
            <span><small>Delivery address</small><strong>{retrievedDeal.destinationAddress || "Not provided"}</strong></span>
            <span><small>Last updated</small><strong>{retrievedDeal.updatedAt ? new Date(retrievedDeal.updatedAt).toLocaleDateString() : "—"}</strong></span>
          </div>
          {retrievedDeal.deliveryNotes && <p>{retrievedDeal.deliveryNotes}</p>}
        </article>}
        <small>Codes expire after 30 days. Invalid, expired, or other vendors’ codes return the same generic response.</small>
      </section>

      <section className="direct-deals-panel">
        <div className="direct-deals-panel-heading"><PlusCircle size={20} /><div><h2>Create a deal</h2><p>Buyer email is optional. Add it only if you know the buyer’s verified Kejetia account email; otherwise, save the deal without linking an account.</p></div></div>
        <form className="direct-deal-create-form" onSubmit={createDeal}>
          <label>Buyer’s verified account email (optional)<input type="email" autoComplete="email" maxLength={254} value={draft.buyerEmail} onChange={e => change("buyerEmail", e.target.value)} /><small>Leave blank if you do not know it. The deal will still be saved under your vendor account.</small></label>
          <label>Product or deal description<input required maxLength={240} value={draft.productDescription} onChange={e => change("productDescription", e.target.value)} /></label>
          <div className="direct-deal-form-grid">
            <label>Quantity<input type="number" min="1" max="100000" step="1" required value={draft.quantity} onChange={e => change("quantity", e.target.value)} /></label>
            <label>Agreed price (GH₵)<input type="number" min="0.01" max="100000000" step="0.01" required value={draft.agreedPrice} onChange={e => change("agreedPrice", e.target.value)} /></label>
          </div>
          <div className="direct-deal-form-grid">
            <label>Delivery person’s name<input required maxLength={120} value={draft.deliveryPersonName} onChange={e => change("deliveryPersonName", e.target.value)} /></label>
            <label>Delivery person’s phone<input type="tel" required maxLength={40} value={draft.deliveryPersonPhone} onChange={e => change("deliveryPersonPhone", e.target.value)} /></label>
          </div>
          <div className="direct-deal-form-grid">
            <label>Origin town<input required maxLength={120} value={draft.originTown} onChange={e => change("originTown", e.target.value)} /></label>
            <label>Destination town<input required maxLength={120} value={draft.destinationTown} onChange={e => change("destinationTown", e.target.value)} /></label>
          </div>
          <label>Destination address<input required maxLength={240} value={draft.destinationAddress} onChange={e => change("destinationAddress", e.target.value)} /></label>
          <label>Delivery notes (optional)<textarea maxLength={500} rows={3} value={draft.deliveryNotes} onChange={e => change("deliveryNotes", e.target.value)} /></label>
          <button className="button button-primary" type="submit" disabled={busy}>{busy ? "Saving deal…" : "Save deal and generate code"}</button>
        </form>
        {code && <div className="direct-deal-code-once" role="status"><CheckCircle2 size={22} /><div><h3>Share this code with the buyer now</h3><p>The code is shown only once. It expires {codeExpiry ? new Date(codeExpiry).toLocaleString() : "in 30 days"}.</p><div className="direct-deal-code-display"><code>{code}</code><button className="button button-secondary" type="button" onClick={() => void copyCode()}><Copy size={15} /> Copy code</button></div><small>Deal reference: {codeDealId || "New deal"}</small><small>{copyMessage || "Share this code privately. Never post it publicly or include it in listing descriptions."}</small></div></div>}
        {message && <p className="form-message" role="status">{message}</p>}
      </section>

      <section className="direct-deals-history">
        <div className="direct-deals-history-heading"><div><span className="section-kicker">YOUR BUSINESS</span><h2>Direct-deal records</h2></div><button className="button button-secondary" type="button" onClick={() => void load()} disabled={loading}><RefreshCw size={15} /> Refresh</button></div>
        {loading ? <p role="status">Loading deals…</p> : items.length === 0 ? <div className="direct-deals-empty"><h3>No deals recorded</h3><p>Create a deal after you and the buyer agree on the terms directly.</p></div> : <div className="direct-deals-list">{items.map(item => <article className="direct-deal-card" key={item._id}><div className="direct-deal-card-top"><div><h3>{item.productDescription}</h3><p>Destination: {item.destinationTown || "Not provided"}</p></div><span className={"direct-deal-status status-" + item.status}>{statusLabel(item.status)}</span></div><div className="direct-deal-card-details"><span><small>Agreed amount</small><strong>{money(item.agreedPrice, item.currency)}</strong></span><span><small>Quantity</small><strong>{item.quantity}</strong></span><span><small>Last updated</small><strong>{item.updatedAt ? new Date(item.updatedAt).toLocaleDateString() : "—"}</strong></span></div><div className="direct-deal-actions"><button className="button button-secondary" type="button" onClick={() => void reissueCode(item._id)} disabled={reissuingDealId === item._id}>{reissuingDealId === item._id ? "Generating…" : "Generate replacement code"}</button>{item.status === "outstanding" && <button className="button button-secondary" type="button" onClick={() => void updateStatus(item._id, "in_transit")}>Mark in transit</button>}{["outstanding", "in_transit"].includes(item.status) && <button className="button button-primary" type="button" onClick={() => void updateStatus(item._id, "completed")}>Mark completed</button>}{["outstanding", "in_transit"].includes(item.status) && <button className="button button-secondary" type="button" onClick={() => void updateStatus(item._id, "cancelled")}>Cancel deal</button>}</div></article>)}</div>}
      </section>
    </div>
  </main>;
}
