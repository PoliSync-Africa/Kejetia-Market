"use client";

import { Suspense, useEffect, useRef, useState } from "react";
import { trackMarketplaceEvent } from "@/lib/analytics-client";
import { useSearchParams } from "next/navigation";
import Link from "next/link";
import { ArrowLeft, CreditCard, ExternalLink, ShieldCheck } from "lucide-react";

type CheckoutItem = {
  productId: string;
  name: string;
  quantity: number;
  listPrice: number;
  unitPrice: number;
  discountPercent: number;
  promotionLabel?: string | null;
  image: string;
  description: string;
  category: string;
  brand: string;
  sku: string;
  condition: string;
  warranty: string;
  shippingInfo: string;
  sizes: string[];
  colors: string[];
};

type OrderSummary = {
  items?: CheckoutItem[];
  productSavings: number;
  subtotal: number;
  platformFee: number;
  feeRatePercent: number;
  sellerNet: number;
  shippingFee: number;
  deliveryFee: number;
  tax: number;
  discount: number;
  total: number;
  currency: string;
  status: string;
  paid: boolean;
};

function CheckoutContent() {
  const params = useSearchParams();
  const orderId = params.get("orderId") || "";
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState<string | null>(null);
  const [summary, setSummary] = useState<OrderSummary | null>(null);
  const [summaryOrderId, setSummaryOrderId] = useState("");
  const [selectedProduct, setSelectedProduct] = useState<CheckoutItem | null>(null);
  const [summaryLoading, setSummaryLoading] = useState(true);
  const checkoutTracked = useRef(false);

  useEffect(() => {
    let active = true;
    setSummary(null);
    setSummaryOrderId("");
    setSummaryLoading(true);
    setMessage("");
    if (!orderId) {
      setMessage("Order reference is missing.");
      setSummaryLoading(false);
      return;
    }
    fetch("/api/auth/me", { cache: "no-store", credentials: "same-origin" })
      .then(async (authResponse) => {
        const authPayload = await authResponse.json().catch(() => ({}));
        if (!authResponse.ok || authPayload?.authenticated !== true) {
          const returnTo = `/checkout?orderId=${encodeURIComponent(orderId)}`;
          window.location.replace(`/account?returnTo=${encodeURIComponent(returnTo)}&authReason=checkout`);
          throw new Error("Redirecting to sign in.");
        }
      })
      .then(() => fetch(`/api/orders/${encodeURIComponent(orderId)}/summary`, { cache: "no-store", credentials: "same-origin" }))
      .then(async (response) => {
        const payload = await response.json().catch(() => ({}));
        if (!response.ok) throw new Error(payload.error || "Unable to load order summary.");
        if (active) {
        setSummary(payload as OrderSummary);
        setSummaryOrderId(orderId);
        if (payload.paid !== true && !checkoutTracked.current) {
          checkoutTracked.current = true;
          void trackMarketplaceEvent("begin_checkout");
        }
      }
      })
      .catch((error: unknown) => {
        if (active) setMessage(error instanceof Error ? error.message : "Unable to load order summary.");
      })
      .finally(() => { if (active) setSummaryLoading(false); });
    return () => { active = false; };
  }, [orderId]);

  const money = (value: number) =>
    new Intl.NumberFormat("en-GH", { style: "currency", currency: "GHS" }).format(value || 0);

  async function start(provider: "paystack" | "flutterwave") {
    setBusy(provider);
    setMessage("");
    try {
      const response = await fetch(`/api/payments/${provider}/initialize`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ orderId })
      });
      const data = await response.json().catch(() => ({}));
      setBusy(null);
      if (!response.ok) {
        setMessage(data.error || "Unable to initialize payment.");
        return;
      }
      const redirectUrl = data.authorizationUrl || data.checkoutUrl;
      if (typeof redirectUrl !== "string" || !redirectUrl) {
        setMessage("The payment provider did not return a checkout URL.");
        return;
      }
      window.location.assign(redirectUrl);
    } catch {
      setBusy(null);
      setMessage("Unable to reach the payment service.");
    }
  }

  return (
    <div className="checkout-landing">
      <div className="secure-panel">
        <ShieldCheck size={40} />
        <span className="section-kicker">SECURE CHECKOUT</span>
        <h1>Review your order and payment.</h1>
        <p>Review your order total before choosing Paystack or Flutterwave for secure payment. Standard shipping is based on the total number of items in your order. Delivery charges are paid upon delivery.</p>

        {summaryLoading ? <div className="loading-card">Loading your order total…</div> : summary && summaryOrderId === orderId ? (
          <section className="dashboard-card checkout-fee-summary" aria-label="Order total breakdown">
            <h2>Order Summary &amp; Payment</h2>
            {summary.items?.map((item, index) => (
              <div className="finance-row" key={`${item.productId || item.name}-${index}`}>
                <span>
                  <button
                    type="button"
                    className="checkout-product-link"
                    onClick={() => setSelectedProduct(item)}
                    aria-label={`View details for ${item.name}`}
                    style={{ padding: 0, border: 0, background: "transparent", color: "inherit", textAlign: "left", textDecoration: "underline", textUnderlineOffset: "3px", cursor: "pointer", font: "inherit", fontWeight: 600 }}
                  >{item.name}</button> × {item.quantity}
                  {item.promotionLabel && (
                    <small className="checkout-note" style={{ display: "block" }}>{item.promotionLabel}</small>
                  )}
                  {item.discountPercent > 0 && (
                    <small className="checkout-note" style={{ display: "block" }}>
                      <s>{money(item.listPrice)}</s> · {item.discountPercent}% off
                    </small>
                  )}
                  <small className="checkout-note" style={{ display: "block" }}>Select product name to view details</small>
                </span>
                <strong>{money(item.unitPrice * item.quantity)}</strong>
              </div>
            ))}
            {summary.productSavings > 0 && (
              <div className="finance-row"><span>You save on products</span><strong>− {money(summary.productSavings)}</strong></div>
            )}
            <div className="finance-row"><span>Product total</span><strong>{money(summary.subtotal)}</strong></div>
            <div className="finance-row"><span>Standard Shipping Fee</span><strong>{money(summary.shippingFee)}</strong></div>
            <div className="finance-row"><span>Delivery Fee (Pay on Delivery)</span><strong>{money(summary.deliveryFee)}</strong></div>
            <div className="finance-row"><span>Taxes</span><strong>{money(summary.tax)}</strong></div>
            {summary.discount > 0 && <div className="finance-row"><span>Additional discount</span><strong>− {money(summary.discount)}</strong></div>}
            <div className="finance-row finance-total"><span>Total Due at Checkout</span><strong>{money(summary.total)}</strong></div>
            <small className="checkout-note">Shipping fees are collected for Kejetia Market Online Shopping Mall. The 5% platform commission is deducted from seller proceeds and is not added to the buyer’s bill. Delivery is payable upon delivery.</small>
          </section>
        ) : null}

        {selectedProduct && (
          <div className="product-modal-backdrop" role="presentation" onClick={() => setSelectedProduct(null)}>
            <section className="product-modal" role="dialog" aria-modal="true" aria-label={`Product details: ${selectedProduct.name}`} onClick={(event) => event.stopPropagation()}>
              <button type="button" className="product-modal-close" onClick={() => setSelectedProduct(null)} aria-label="Close product details">×</button>
              <div className="detail-summary">
                <span className="product-category">{selectedProduct.category || "Product information"}</span>
                <h2>{selectedProduct.name}</h2>
                <div className="detail-price">{money(selectedProduct.unitPrice)} {selectedProduct.discountPercent > 0 && <del>{money(selectedProduct.listPrice)}</del>}</div>
                <p className="detail-description">{selectedProduct.description || "The seller has not provided a detailed description for this item."}</p>
                <dl className="checkout-product-specifications">
                  {selectedProduct.brand && <><dt>Brand</dt><dd>{selectedProduct.brand}</dd></>}
                  {selectedProduct.sku && <><dt>SKU</dt><dd>{selectedProduct.sku}</dd></>}
                  {selectedProduct.condition && <><dt>Condition</dt><dd>{selectedProduct.condition}</dd></>}
                  {selectedProduct.sizes.length > 0 && <><dt>Available sizes</dt><dd>{selectedProduct.sizes.join(", ")}</dd></>}
                  {selectedProduct.colors.length > 0 && <><dt>Available colours</dt><dd>{selectedProduct.colors.join(", ")}</dd></>}
                  {selectedProduct.warranty && <><dt>Warranty</dt><dd>{selectedProduct.warranty}</dd></>}
                  {selectedProduct.shippingInfo && <><dt>Shipping information</dt><dd>{selectedProduct.shippingInfo}</dd></>}
                  <dt>Quantity in this order</dt><dd>{selectedProduct.quantity}</dd>
                </dl>
                <button type="button" className="button button-primary" onClick={() => setSelectedProduct(null)}>Return to checkout</button>
              </div>
            </section>
          </div>
        )}

        <div className="provider-buttons">
          <button
            className="payment-provider paystack"
            disabled={!orderId || Boolean(busy) || summaryLoading || !summary || summaryOrderId !== orderId || summary.paid}
            onClick={() => start("paystack")}
          >
            <CreditCard size={19} />
            <span>
              <b>{busy === "paystack" ? "Opening Paystack…" : "Pay with Paystack"}</b>
              <small>Card, bank and supported local channels</small>
            </span>
            <ExternalLink size={16} />
          </button>
          <button
            className="payment-provider flutterwave"
            disabled={!orderId || Boolean(busy) || summaryLoading || !summary || summaryOrderId !== orderId || summary.paid}
            onClick={() => start("flutterwave")}
          >
            <CreditCard size={19} />
            <span>
              <b>{busy === "flutterwave" ? "Opening Flutterwave…" : "Pay with Flutterwave"}</b>
              <small>Card and supported local payment methods</small>
            </span>
            <ExternalLink size={16} />
          </button>

        </div>

        {summary?.paid && <div className="form-message" role="status">This order is already paid.</div>}
        {message && <div className="form-message" role="alert">{message}</div>}
        <small className="checkout-note">Never share your card PIN, OTP or payment credentials with Kejetia Market Online Shopping Mall support staff.</small>
      </div>
    </div>
  );
}

export default function CheckoutPage() {
  return (
    <main className="app-page">
      <div className="app-shell">
        <Link className="back-link" href="/orders"><ArrowLeft size={16} /> Back to orders</Link>
        <Suspense fallback={<div className="loading-card">Preparing secure checkout…</div>}>
          <CheckoutContent />
        </Suspense>
      </div>
    </main>
  );
}
