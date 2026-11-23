"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import MarketplaceImage from "@/components/MarketplaceImage";
import { ArrowLeft, MessageCircle, ShoppingCart, Trash2 } from "lucide-react";

type CartItem = {
  productId: string;
  name: string;
  image: string;
  sellerName: string;
  price: number;
  listPrice?: number;
  discountPercent?: number;
  quantity: number;
  lineTotal?: number;
};
type ProductDetail = CartItem & {
  description?: string;
  category?: string;
  brand?: string;
  condition?: string;
  warranty?: string;
  shippingInfo?: string;
  sizes?: string[];
  colors?: string[];
};
type VendorContact = { phone?: string; whatsappPhone?: string; whatsappSameAsPhone?: boolean };

const money = (value: number) =>
  new Intl.NumberFormat("en-GH", { style: "currency", currency: "GHS" }).format(Number.isFinite(value) ? value : 0);

export default function CartPage() {
  const [items, setItems] = useState<CartItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [message, setMessage] = useState("");
  const [selectedProduct, setSelectedProduct] = useState<ProductDetail | null>(null);
  const [vendorContact, setVendorContact] = useState<VendorContact | null>(null);
  const [detailLoading, setDetailLoading] = useState(false);
  const [removing, setRemoving] = useState<string | null>(null);

  async function loadCart() {
    setLoading(true);
    setMessage("");
    try {
      const response = await fetch("/api/cart", { cache: "no-store", credentials: "same-origin" });
      const payload = await response.json().catch(() => ({}));
      if (response.status === 401) {
        window.location.replace("/account?returnTo=%2Fcart&authReason=cart");
        return;
      }
      if (!response.ok || !Array.isArray(payload.items)) {
        throw new Error(payload.error || "Your saved items could not be loaded.");
      }
      setItems(payload.items as CartItem[]);
      if (typeof payload.warning === "string" && payload.warning) setMessage(payload.warning);
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "Your saved items could not be loaded.");
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => { void loadCart(); }, []);

  async function removeItem(item: CartItem) {
    setRemoving(item.productId);
    setMessage("");
    try {
      const response = await fetch(`/api/cart?productId=${encodeURIComponent(item.productId)}`, {
        method: "DELETE",
        credentials: "same-origin"
      });
      const payload = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(payload.error || "Could not remove this saved item.");
      setItems(current => current.filter(entry => entry.productId !== item.productId));
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "Could not remove this saved item.");
    } finally {
      setRemoving(null);
    }
  }

  async function openProductDetails(item: CartItem) {
    setSelectedProduct(item);
    setVendorContact(null);
    setDetailLoading(true);
    setMessage("");
    try {
      const response = await fetch(`/api/products/${encodeURIComponent(item.productId)}`, { cache: "no-store" });
      const payload = await response.json().catch(() => ({}));
      if (!response.ok || !payload.item) throw new Error(payload.error || "Product details are temporarily unavailable.");
      const product = payload.item as Record<string, unknown>;
      setSelectedProduct({
        ...item,
        description: typeof product.description === "string" ? product.description : "",
        category: typeof product.category === "string" ? product.category : "",
        brand: typeof product.brand === "string" ? product.brand : "",
        condition: typeof product.condition === "string" ? product.condition : "",
        warranty: typeof product.warranty === "string" ? product.warranty : "",
        shippingInfo: typeof product.shippingInfo === "string" ? product.shippingInfo : "",
        sizes: Array.isArray(product.sizes) ? product.sizes.filter((v): v is string => typeof v === "string") : [],
        colors: Array.isArray(product.colors) ? product.colors.filter((v): v is string => typeof v === "string") : []
      });
      setVendorContact(payload.vendorContact && typeof payload.vendorContact === "object" ? payload.vendorContact as VendorContact : null);
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "Product details are temporarily unavailable.");
    } finally {
      setDetailLoading(false);
    }
  }

  const phone = (vendorContact?.phone || "").trim();
  const whatsapp = (vendorContact?.whatsappPhone || (vendorContact?.whatsappSameAsPhone ? phone : "")).replace(/[^\d]/g, "");

  return (
    <main className="app-page">
      <div className="app-shell">
        <Link className="back-link" href="/"><ArrowLeft size={16} /> Continue shopping</Link>
        <div className="page-title">
          <div>
            <span className="section-kicker">SAVED MARKETPLACE ITEMS</span>
            <h1>Your saved items</h1>
            <p>Use this list to revisit products. To buy, contact the seller and arrange payment and delivery directly.</p>
          </div>
          <Link href="/" className="button button-soft">Browse marketplace</Link>
        </div>
        {message && <div className="form-message" role="status">{message}</div>}
        {loading ? <div className="loading-card">Loading your saved items…</div> : items.length === 0 ? (
          <div className="empty-large">
            <ShoppingCart size={42} />
            <h2>No saved items yet</h2>
            <p>Browse the marketplace and open a product to view details and seller contact information.</p>
            <Link className="button button-primary" href="/">Explore products</Link>
          </div>
        ) : (
          <section className="cart-items" aria-label="Saved marketplace items">
            {items.map(item => (
              <article className="cart-item" key={item.productId}>
                <button type="button" className="cart-product-image-link" aria-label={`View details for ${item.name}`} onClick={() => void openProductDetails(item)}>
                  <MarketplaceImage src={item.image} alt={item.name} />
                </button>
                <div className="cart-item-main">
                  <span className="product-category">{item.sellerName}</span>
                  <h3><button type="button" className="cart-product-name-link" onClick={() => void openProductDetails(item)}>{item.name}</button></h3>
                  <b>{money(item.price)}</b>
                  <p className="checkout-note">Saved quantity: {item.quantity}</p>
                  <button className="button button-soft" type="button" onClick={() => void openProductDetails(item)}>View details and contact seller</button>
                </div>
                <button className="delete-link" type="button" disabled={removing === item.productId} onClick={() => void removeItem(item)} aria-label={`Remove ${item.name} from saved items`}>
                  <Trash2 size={14} /> {removing === item.productId ? "Removing…" : "Remove"}
                </button>
              </article>
            ))}
          </section>
        )}
        {selectedProduct && (
          <div className="product-modal-backdrop" role="presentation" onClick={() => setSelectedProduct(null)}>
            <section className="product-modal cart-product-modal" role="dialog" aria-modal="true" aria-label={`Product details: ${selectedProduct.name}`} onClick={event => event.stopPropagation()}>
              <button type="button" className="product-modal-close" onClick={() => setSelectedProduct(null)} aria-label="Close product details">×</button>
              <div className="cart-product-detail-layout">
                <div className="cart-product-detail-image"><MarketplaceImage src={selectedProduct.image} alt={selectedProduct.name} /></div>
                <div className="detail-summary">
                  <span className="product-category">{selectedProduct.category || "Product information"}</span>
                  <h2>{selectedProduct.name}</h2>
                  <p className="cart-product-seller">Sold by {selectedProduct.sellerName}</p>
                  <div className="detail-price">{money(selectedProduct.price)}</div>
                  {detailLoading ? <p role="status" className="checkout-note">Loading product details…</p> : null}
                  <p className="detail-description">{selectedProduct.description || "The seller has not provided a detailed description for this item."}</p>
                  <dl className="checkout-product-specifications">
                    {selectedProduct.brand && <><dt>Brand</dt><dd>{selectedProduct.brand}</dd></>}
                    {selectedProduct.condition && <><dt>Condition</dt><dd>{selectedProduct.condition}</dd></>}
                    {selectedProduct.sizes?.length ? <><dt>Available sizes</dt><dd>{selectedProduct.sizes.join(", ")}</dd></> : null}
                    {selectedProduct.colors?.length ? <><dt>Available colours</dt><dd>{selectedProduct.colors.join(", ")}</dd></> : null}
                    {selectedProduct.warranty && <><dt>Warranty</dt><dd>{selectedProduct.warranty}</dd></>}
                    {selectedProduct.shippingInfo && <><dt>Shipping information</dt><dd>{selectedProduct.shippingInfo}</dd></>}
                  </dl>
                  {phone ? <a className="button button-primary" href={`tel:${phone}`}>Call seller</a> : null}
                  {whatsapp ? <a className="button button-soft" href={`https://wa.me/${whatsapp}`} target="_blank" rel="noreferrer">WhatsApp seller <MessageCircle size={16} /></a> : null}
                  {!phone && !whatsapp ? <p className="checkout-note">Seller contact details are not available for this listing yet. Please view the listing on the marketplace for the latest details.</p> : null}
                  <p className="checkout-note">Agree on payment, collection or delivery directly with the seller. Kejetia Market does not collect payment for this purchase.</p>
                </div>
              </div>
            </section>
          </div>
        )}
      </div>
    </main>
  );
}
