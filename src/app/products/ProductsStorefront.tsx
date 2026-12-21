"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { ArrowDownUp, ArrowRight, BadgeCheck, ChevronRight, MessageCircle, Search, SlidersHorizontal, X } from "lucide-react";
import MarketplaceImage from "@/components/MarketplaceImage";
import styles from "./ProductsStorefront.module.css";

type Product = {
  _id: string;
  name: string;
  description?: string;
  category?: string;
  price: number;
  previousPrice?: number;
  discountPercent?: number;
  promotionLabel?: string;
  images?: string[];
  image?: string;
  brand?: string;
  rating?: number;
  reviews?: number;
  stock?: number;
  seller?: string;
  sellerStoreName?: string;
  sellerBusinessVerified?: boolean;
  condition?: string;
  warranty?: string;
};
type VendorContact = { phone?: string; whatsappPhone?: string; whatsappSameAsPhone?: boolean };
type ProductDetail = { item: Product; vendorContact?: VendorContact };
type CatalogueResponse = { items?: Product[]; pagination?: { total?: number; hasMore?: boolean; nextOffset?: number | null }; error?: string };
type SeoProductLink = { slug: string; name: string };

const CATEGORIES = [
  "Phones & tablets", "Fashion", "Home & living", "Computing", "Beauty", "Groceries",
  "Appliances", "Sports & outdoors", "Baby & kids", "Automotive", "Books & stationery",
  "Health & wellness", "Pet supplies", "Office supplies", "Jewelry & watches", "Furniture",
  "Garden & outdoors", "Food & drinks"
];
const money = (value: number) => new Intl.NumberFormat("en-GH", {
  style: "currency", currency: "GHS", maximumFractionDigits: 2
}).format(Number.isFinite(value) ? value : 0);
const imageFor = (product: Product) => product.images?.find((image) => typeof image === "string" && image.trim()) || product.image || "/assets/product-image-placeholder.svg";
const cleanPhone = (phone?: string) => {
  const digits = (phone || "").replace(/\D/g, "");
  if (digits.startsWith("00")) return digits.slice(2);
  if (digits.startsWith("0") && digits.length === 10) return "233" + digits.slice(1);
  return digits;
};

export default function ProductsStorefront({ seoProductLinks = [], initialCatalogueStatus = "unavailable" }: { seoProductLinks?: SeoProductLink[]; initialCatalogueStatus?: "available" | "empty" | "unavailable" }) {
  const [query, setQuery] = useState("");
  const [category, setCategory] = useState("");
  const [sort, setSort] = useState("featured");
  const [items, setItems] = useState<Product[]>([]);
  const [total, setTotal] = useState(0);
  const [offset, setOffset] = useState(0);
  const [hasMore, setHasMore] = useState(false);
  const [loading, setLoading] = useState(initialCatalogueStatus === "available");
  const [loadingMore, setLoadingMore] = useState(false);
  const [error, setError] = useState(initialCatalogueStatus === "unavailable" ? "The catalogue could not be reached. Please try again." : "");
  const [selected, setSelected] = useState<Product | null>(null);
  const [detail, setDetail] = useState<ProductDetail | null>(null);
  const [detailLoading, setDetailLoading] = useState(false);

  const load = useCallback(async (nextOffset = 0, append = false) => {
    if (append) setLoadingMore(true);
    else { setLoading(true); setError(""); }
    try {
      const params = new URLSearchParams({ limit: "24", offset: String(nextOffset), sort });
      if (query.trim()) params.set("q", query.trim());
      if (category) params.set("category", category);
      const response = await fetch("/api/products?" + params.toString(), { cache: "no-store" });
      const payload = await response.json() as CatalogueResponse;
      if (!response.ok) throw new Error(payload.error || "We couldn’t load products. Please try again.");
      const nextItems = Array.isArray(payload.items) ? payload.items : [];
      setItems((current) => append ? [...current, ...nextItems] : nextItems);
      setTotal(Number(payload.pagination?.total || 0));
      setOffset(Number(payload.pagination?.nextOffset ?? nextOffset + nextItems.length));
      setHasMore(Boolean(payload.pagination?.hasMore));
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Products are temporarily unavailable.");
      if (!append) setItems([]);
    } finally {
      setLoading(false);
      setLoadingMore(false);
    }
  }, [category, query, sort]);

  useEffect(() => { void load(0, false); }, [load]);

  useEffect(() => {
    if (!selected) { setDetail(null); return; }
    let cancelled = false;
    setDetailLoading(true);
    fetch("/api/products/" + encodeURIComponent(selected._id), { cache: "no-store" })
      .then(async (response) => {
        const payload = await response.json() as ProductDetail & { error?: string };
        if (!response.ok) throw new Error(payload.error || "Product details are unavailable.");
        if (!cancelled) setDetail(payload);
      })
      .catch(() => { if (!cancelled) setDetail({ item: selected }); })
      .finally(() => { if (!cancelled) setDetailLoading(false); });
    return () => { cancelled = true; };
  }, [selected]);

  const shownRange = useMemo(() => {
    if (!total) return "No products";
    return "Showing " + Math.min(items.length, total) + " of " + total + " products";
  }, [items.length, total]);

  const activeProduct = detail?.item || selected;
  const phone = cleanPhone(detail?.vendorContact?.phone);
  const whatsapp = cleanPhone(detail?.vendorContact?.whatsappPhone || (detail?.vendorContact?.whatsappSameAsPhone ? detail?.vendorContact?.phone : ""));
  const whatsappUrl = whatsapp ? "https://wa.me/" + whatsapp + "?text=" + encodeURIComponent("Hello, I’m interested in " + (activeProduct?.name || "your product") + " on Kejetia Online Mall.") : "";

  return (
    <main className={styles.page}>
      <header className={styles.siteNav}><Link href="/" className={styles.brand}><MarketplaceImage src="/kejetia-market-logo-380.webp" alt="Kejetia Online Mall" width={44} height={44} priority /><span>Kejetia <strong>Online Mall</strong><small>DISCOVER MORE. SHOP WITH CONFIDENCE.</small></span></Link><nav aria-label="Storefront navigation"><Link href="/">Home</Link><a href="#product-catalogue" aria-current="page">Products</a><Link href="/seller/onboarding">Become a vendor</Link></nav><Link href="/account" className={styles.navAction}>My account <ArrowRight size={15}/></Link></header>
      <section className={styles.hero}>
        <div className={styles.heroCopy}>
          <span className={styles.eyebrow}>KEJETIA ONLINE MALL · GHANA</span>
          <h1>Find something <span>you’ll love.</span></h1>
          <p>Explore everyday essentials, new finds and local brands. See a product you like? Connect directly with the vendor to arrange your purchase.</p>
          <a className={styles.heroCta} href="#product-catalogue">Explore products <ArrowRight size={17} /></a>
          <div className={styles.trustLine}><span><BadgeCheck size={16} /> Approved vendors</span><span><MessageCircle size={16} /> Direct seller contact</span></div>
        </div>
        <div className={styles.heroArt} aria-label="Marketplace shopping inspiration">
          <div className={styles.heroImageMain}><MarketplaceImage src="https://images.unsplash.com/photo-1498049794561-7780e7231661?auto=format&fit=crop&w=900&q=80" alt="Shopping finds" width={560} height={440} priority /></div>
          <div className={styles.heroNote}><span>GOOD FINDS.</span><strong>Great prices.</strong><small>All in one market.</small></div>
          <div className={styles.heroImageSmall}><MarketplaceImage src="https://images.unsplash.com/photo-1607082349566-187342175e2f?auto=format&fit=crop&w=500&q=80" alt="Gift and shopping products" width={220} height={170} /></div>
        </div>
      </section>

      <section className={styles.catalogue} id="product-catalogue">
        <div className={styles.headingRow}>
          <div><span className={styles.eyebrow}>DISCOVER YOUR NEXT FIND</span><h2>Shop products</h2><p>Browse current listings from eligible vendors across Ghana.</p></div>
          <div className={styles.resultCount}>{shownRange}</div>
        </div>
        {seoProductLinks.length > 0 && (
          <nav aria-label="Browse current product listings" style={{ margin: "0 0 18px", lineHeight: 1.8 }}>
            <span>Browse current listings: </span>
            {seoProductLinks.map((item, index) => (
              <span key={item.slug}>
                {index > 0 ? " · " : ""}
                <Link href={"/product/" + encodeURIComponent(item.slug)}>{item.name}</Link>
              </span>
            ))}
          </nav>
        )}
        <form className={styles.toolbar} onSubmit={(event) => { event.preventDefault(); void load(0, false); }}>
          <label className={styles.searchBox}><Search size={19} /><input value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Search products, brands or categories" aria-label="Search products" /><button type="submit">Search</button></label>
          <label className={styles.selectBox}><SlidersHorizontal size={17} /><select value={category} onChange={(event) => setCategory(event.target.value)} aria-label="Filter by category"><option value="">All categories</option>{CATEGORIES.map((name) => <option key={name} value={name}>{name}</option>)}</select></label>
          <label className={styles.selectBox}><ArrowDownUp size={17} /><select value={sort} onChange={(event) => setSort(event.target.value)} aria-label="Sort products"><option value="featured">Featured</option><option value="rating">Top rated</option><option value="price-low">Price: low to high</option><option value="price-high">Price: high to low</option></select></label>
        </form>
        <div className={styles.categoryChips} aria-label="Popular categories">
          <button className={!category ? styles.chipActive : ""} onClick={() => setCategory("")} type="button">All products</button>
          {CATEGORIES.slice(0, 7).map((name) => <button key={name} className={category === name ? styles.chipActive : ""} onClick={() => setCategory(category === name ? "" : name)} type="button">{name}</button>)}
        </div>

        {loading ? <div className={styles.statePanel}><span className={styles.spinner} /><h3>Finding great products…</h3><p>Loading current listings from approved vendors.</p></div> :
          error ? <div className={styles.statePanel}><h3>We couldn’t load the catalogue</h3><p>{error}</p><button className={styles.primaryButton} onClick={() => void load(0, false)}>Try again</button></div> :
          items.length === 0 ? <div className={styles.statePanel}><span className={styles.emptyIcon}><Search size={24} /></span><h3>No matching products yet</h3><p>Try another search or clear your category filter to explore all listings.</p><button className={styles.primaryButton} onClick={() => { setQuery(""); setCategory(""); }}>Show all products</button></div> :
          <div className={styles.productGrid}>
            {items.map((product) => {
              const discounted = Number(product.previousPrice) > Number(product.price);
              return <article className={styles.productCard} key={product._id}>
                <button className={styles.productImage} type="button" onClick={() => setSelected(product)} aria-label={"View " + product.name}>
                  <MarketplaceImage src={imageFor(product)} alt={product.name} width={360} height={300} />
                  {discounted && <span className={styles.discountTag}>{product.discountPercent ? Math.round(product.discountPercent) + "% off" : "Special price"}</span>}
                  {product.promotionLabel && <span className={styles.promoTag}>{product.promotionLabel}</span>}
                </button>
                <div className={styles.productInfo}>
                  <span className={styles.productCategory}>{product.category || "Marketplace find"}</span>
                  <button className={styles.productName} type="button" onClick={() => setSelected(product)}>{product.name}</button>
                  <div className={styles.vendorName}>{product.sellerBusinessVerified && <BadgeCheck size={14} />} {product.seller || "Kejetia vendor"}</div>
                  <div className={styles.priceRow}><strong>{money(Number(product.price) || 0)}</strong>{discounted && <del>{money(Number(product.previousPrice))}</del>}</div>
                  <button className={styles.contactButton} type="button" onClick={() => setSelected(product)}>View product <ArrowRight size={15} /></button>
                </div>
              </article>;
            })}
          </div>
        }
        {!loading && !error && hasMore && <div className={styles.loadMoreWrap}><button className={styles.loadMore} disabled={loadingMore} onClick={() => void load(offset, true)}>{loadingMore ? "Loading more…" : "Load more products"} <ChevronRight size={17} /></button></div>}
      </section>

      {selected && activeProduct && <div className={styles.modalBackdrop} role="presentation" onMouseDown={(event) => { if (event.target === event.currentTarget) setSelected(null); }}>
        <section className={styles.detailModal} role="dialog" aria-modal="true" aria-labelledby="product-detail-title">
          <button className={styles.closeButton} type="button" onClick={() => setSelected(null)} aria-label="Close product details"><X size={20} /></button>
          <div className={styles.detailImage}><MarketplaceImage src={imageFor(activeProduct)} alt={activeProduct.name} width={620} height={620} /></div>
          <div className={styles.detailCopy}>
            <span className={styles.eyebrow}>{activeProduct.category || "KEJETIA ONLINE MALL"}</span>
            <h2 id="product-detail-title">{activeProduct.name}</h2>
            <div className={styles.detailPrice}>{money(Number(activeProduct.price) || 0)} {Number(activeProduct.previousPrice) > Number(activeProduct.price) && <del>{money(Number(activeProduct.previousPrice))}</del>}</div>
            <p className={styles.detailDescription}>{activeProduct.description || "The vendor has not added a description yet. Contact the vendor to confirm product details, availability and delivery options."}</p>
            <dl className={styles.specList}>
              {activeProduct.brand && <div><dt>Brand</dt><dd>{activeProduct.brand}</dd></div>}
              {activeProduct.condition && <div><dt>Condition</dt><dd>{activeProduct.condition}</dd></div>}
              {activeProduct.warranty && <div><dt>Warranty</dt><dd>{activeProduct.warranty}</dd></div>}
              {typeof activeProduct.stock === "number" && <div><dt>Availability</dt><dd>{activeProduct.stock > 0 ? "In stock" : "Check with vendor"}</dd></div>}
            </dl>
            <div className={styles.contactPanel}><strong>Arrange your purchase directly</strong><p>Confirm the final price, availability, delivery and payment with the vendor before paying.</p>
              {detailLoading && <small>Loading vendor contact…</small>}
              <div className={styles.contactActions}>
                {phone && <a className={styles.primaryButton} href={"tel:+" + phone}>Call vendor</a>}
                {whatsappUrl && <a className={styles.whatsappButton} href={whatsappUrl} target="_blank" rel="noreferrer"><MessageCircle size={17} /> WhatsApp vendor</a>}
                {!detailLoading && !phone && !whatsappUrl && <span className={styles.noContact}>Vendor contact is not available for this listing.</span>}
              </div>
            </div>
          </div>
        </section>
      </div>}
    </main>
  );
}
