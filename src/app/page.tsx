"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import {
  ArrowRight, ArrowUpRight, BadgeCheck, Bell, Bike,
  Clock3, CreditCard, Headphones, Heart, Lamp, Laptop, Menu,
  PackageCheck, Search, ShieldCheck, Shirt, ShoppingBag, ShoppingBasket,
  Smartphone, Sparkles, Star, Store, Truck, UserRound, X, ShoppingCart
} from "lucide-react";
import { categories, products as previewProducts } from "@/data/products";

const iconMap: Record<string, typeof Smartphone> = {
  smartphone: Smartphone, shirt: Shirt, lamp: Lamp, laptop: Laptop, sparkles: Sparkles,
  "shopping-basket": ShoppingBasket, refrigerator: PackageCheck, bike: Bike,
  baby: Heart, car: Truck, book: PackageCheck, "health-beauty": Sparkles,
  "pet-supplies": Heart, "office-supplies": Laptop, "jewelry-watches": Clock3,
  "garden-outdoors": Bike, furniture: Lamp, "food-drinks": ShoppingBasket
};

const languageOptions = [
  { value: "en", label: "English" },
  { value: "tw", label: "Asante Twi" },
  { value: "fr", label: "Français" }
] as const;
type Language = (typeof languageOptions)[number]["value"];

const translations: Record<Language, Record<string, string>> = {
  en: {
    searchPlaceholder:"Search products, brands and more...", search:"Search", account:"Account", saved:"Saved", bag:"Cart", language:"Language",
    shopByCategory:"Shop by category", todaysFinds:"Today's finds", deals:"Deals & offers", localSellers:"Local sellers", newArrivals:"New arrivals", advertise:"Advertise", startSelling:"Start selling",
    heroEyebrow:"YOUR MARKETPLACE, REIMAGINED", heroLine1:"Good finds.", heroLine2:"Great prices.", heroLine3:"Right here.",
    heroDescription:"Discover everyday essentials, new favourites and local brands — all in one place.", explore:"Explore the marketplace", sellPrompt:"Have something to sell?",
    shopConfidence:"Shop with confidence", convenientCheckout:"Convenient checkout",
    categoryEyebrow:"FIND YOUR NEXT FAVOURITE", shopCategory:"Shop by category", categoryDescription:"A little bit of everything, all in one market.", browseAll:"Browse all products",
    productEyebrow:"CURATED FOR YOU", productHeading:"Worth a closer look", productDescription:"Discover interesting finds from marketplace sellers.", items:"items", sortBy:"Sort by", featured:"Featured", topRated:"Top rated", priceLow:"Price: low to high", priceHigh:"Price: high to low",
    noMatches:"No matches just yet", tryAnother:"Try another search or explore all categories.", showAll:"Show all products"
  },
  tw: {
    searchPlaceholder:"Hwe nneɛma, brand ne afoforo...", search:"Hwe", account:"Akontaabu", saved:"Nneɛma a wɔakora so", bag:"Kɛntɛn", language:"Kasa",
    shopByCategory:"Tɔ nneɛma sɛnea wɔakuw wɔn", todaysFinds:"Nneɛma a ɛwɔ hɔ nnɛ", deals:"Apɔwmuden ne mfaso", localSellers:"Mpɔtam hɔ adetɔnfo", newArrivals:"Nneɛma foforo", advertise:"Bɔ dawuru", startSelling:"Fi ase tɔn",
    heroEyebrow:"WO GUADIBEA, WƆASIESIE NO FOFORO", heroLine1:"Nneɛma pa.", heroLine2:"Boɔ pa.", heroLine3:"Ɛha ara.",
    heroDescription:"Hwe nneɛma a wode di da biara, nneɛma foforo ne mpɔtam hɔ brand wɔ beae baako.", explore:"Hwe guadibea no", sellPrompt:"Wowɔ biribi a wobɛtɔn?",
    shopConfidence:"Tɔ nneɛma wɔ ahotoso mu", convenientCheckout:"Tua ka wɔ ɔkwan a ɛyɛ mmerɛw so",
    categoryEyebrow:"HWE BIRIBI FOFORO A WOPƐ", shopCategory:"Tɔ nneɛma sɛnea wɔakuw wɔn", categoryDescription:"Nneɛma ahorow pii wɔ guadibea baako.", browseAll:"Hwe nneɛma nyinaa",
    productEyebrow:"WƆAPAW AMA WO", productHeading:"Hwe yiye", productDescription:"Hwe nneɛma a adetɔnfo wɔ wɔ guadibea yi so.", items:"nneɛma", sortBy:"Fa nhyehyɛe yi so", featured:"Wɔapaw", topRated:"Nneɛma a wɔkamfo kyerɛ", priceLow:"Boɔ: ketewa kɔ kɛse", priceHigh:"Boɔ: kɛse kɔ ketewa",
    noMatches:"Yɛnhuu nea wohwehwɛ no", tryAnother:"Sesa wo nhwehwɛmu anaa hwe akuw no nyinaa.", showAll:"Kyerɛ nneɛma nyinaa"
  },
  fr: {
    searchPlaceholder:"Rechercher des produits, marques et plus...", search:"Rechercher", account:"Compte", saved:"Favoris", bag:"Panier", language:"Langue",
    shopByCategory:"Acheter par catégorie", todaysFinds:"Les trouvailles du jour", deals:"Offres et promotions", localSellers:"Vendeurs locaux", newArrivals:"Nouveautés", advertise:"Publicité", startSelling:"Commencer à vendre",
    heroEyebrow:"VOTRE MARCHÉ, RÉINVENTÉ", heroLine1:"De belles trouvailles.", heroLine2:"De bons prix.", heroLine3:"Juste ici.",
    heroDescription:"Découvrez des essentiels du quotidien, de nouveaux coups de cœur et des marques locales au même endroit.", explore:"Explorer la marketplace", sellPrompt:"Quelque chose à vendre ?",
    shopConfidence:"Achetez en confiance", convenientCheckout:"Paiement pratique",
    categoryEyebrow:"TROUVEZ VOTRE PROCHAIN COUP DE CŒUR", shopCategory:"Acheter par catégorie", categoryDescription:"Un peu de tout, dans un seul marché.", browseAll:"Voir tous les produits",
    productEyebrow:"SÉLECTIONNÉ POUR VOUS", productHeading:"À découvrir de plus près", productDescription:"Découvrez les trouvailles des vendeurs de la marketplace.", items:"articles", sortBy:"Trier par", featured:"À la une", topRated:"Les mieux notés", priceLow:"Prix : croissant", priceHigh:"Prix : décroissant",
    noMatches:"Aucun résultat pour le moment", tryAnother:"Essayez une autre recherche ou explorez toutes les catégories.", showAll:"Afficher tous les produits"
  }
};

const categoryTranslations: Record<Language, Record<string, string>> = {
  en: {},
  tw: {
    "Phones & tablets":"Telefon ne tablyɛt", Fashion:"Ntade ne ahosiesie", "Home & living":"Fie nneɛma", Computing:"Kɔmputa", Beauty:"Ahosiesie", Groceries:"Nnuan ne nneɛma a wɔtɔ daa", Appliances:"Fie mfiri", "Sports & outdoors":"Agodie ne abɔnten", "Baby & kids":"Mmɔfra ne nkokoaa", Automotive:"Kar ne akwantuo", "Books & stationery":"Nwoma ne kyerɛwdeɛ", "Health & wellness":"Apɔwmuden", "Pet supplies":"Mmoa a wɔyɛ fie", "Office supplies":"Adwumayɛbea nneɛma", "Jewelry & watches":"Ahosiesie ne dɔn", Furniture:"Fie dan nneɛma", "Garden & outdoors":"Turo ne abɔnten", "Food & drinks":"Nnuan ne anonne"
  },
  fr: {
    "Phones & tablets":"Téléphones et tablettes", Fashion:"Mode", "Home & living":"Maison et décoration", Computing:"Informatique", Beauty:"Beauté", Groceries:"Épicerie", Appliances:"Électroménager", "Sports & outdoors":"Sport et plein air", "Baby & kids":"Bébés et enfants", Automotive:"Automobile", "Books & stationery":"Livres et papeterie", "Health & wellness":"Santé et bien-être", "Pet supplies":"Articles pour animaux", "Office supplies":"Fournitures de bureau", "Jewelry & watches":"Bijoux et montres", Furniture:"Mobilier", "Garden & outdoors":"Jardin et plein air", "Food & drinks":"Aliments et boissons"
  }
};

type SellerBusinessType = "retail" | "wholesale" | "suppliers" | "manufacturers";
const businessTypeLabels: Record<SellerBusinessType, string> = { retail: "Retail", wholesale: "Wholesale", suppliers: "Suppliers", manufacturers: "Manufacturers" };
type MarketplaceProduct = (typeof previewProducts)[number] & { businessType?: string };

const ghanaCedis = (value: number) =>
  new Intl.NumberFormat("en-GH", { style: "currency", currency: "GHS", maximumFractionDigits: 2 }).format(value);

export default function HomePage() {
  const [search, setSearch] = useState("");
  const [profilePhotoUrl, setProfilePhotoUrl] = useState<string | null>(null);
  const [firstName, setFirstName] = useState("");
  const [notificationsOpen, setNotificationsOpen] = useState(false);
  const [savedOpen, setSavedOpen] = useState(false);
  useEffect(() => { fetch("/api/auth/me", { cache: "no-store" }).then(async r => r.ok ? r.json() : null).then(data => { setProfilePhotoUrl(data?.user?.profilePhotoUrl || null); setFirstName(data?.user?.firstName || data?.user?.legalFirstName || ""); }).catch(() => {}); }, []);
  const [catalogue, setCatalogue] = useState<MarketplaceProduct[]>(previewProducts);
  const [catalogueStatus, setCatalogueStatus] = useState<"loading" | "preview" | "database" | "error">("loading");
  const [activeCategory, setActiveCategory] = useState("All");
  const [activeBusinessType, setActiveBusinessType] = useState("");
  const [sort, setSort] = useState("featured");
  const [cart, setCart] = useState<Record<string, number>>({});
  const [cartReady, setCartReady] = useState(false);
  const [wishlist, setWishlist] = useState<string[]>([]);
  const [wishlistReady, setWishlistReady] = useState(false);
  const [notice, setNotice] = useState("");
  const [selectedProduct, setSelectedProduct] = useState<((typeof previewProducts)[number] & { images?: string[]; description?: string; sizes?: string[]; colors?: string[]; options?: Record<string,string[]>; stock?: number; sku?: string; brand?: string; warranty?: string; shippingInfo?: string; condition?: string }) | null>(null);
  const [activePhoto, setActivePhoto] = useState(0);
  const [selectedSize, setSelectedSize] = useState("");
  const [selectedColor, setSelectedColor] = useState("");
  const [reviewText, setReviewText] = useState("");
  const [reviewRating, setReviewRating] = useState(5);
  const [reviewsByProduct, setReviewsByProduct] = useState<Record<string, Array<{rating:number;text:string;date:string}>>>({});
  const [mobileMenu, setMobileMenu] = useState(false);
  const commercialBanner = "data:image/jpeg;base64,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";
  const demoStripAds = useMemo(() => [{ name: "Kejetia Market Online Shopping Mall", businessName: "Everything you need, all in one place", creativeUrl: commercialBanner, destinationUrl: "/shop" }], []);
  const [stripAdIndex, setStripAdIndex] = useState(0);
  const visibleStripAds = demoStripAds;
  const [language, setLanguage] = useState<Language>("en");
  const [promoIndex, setPromoIndex] = useState(0);
  const [promoOrder, setPromoOrder] = useState<string[]>([]);
  const promoTouchStartX = useRef<number | null>(null);
  const t = (key: string) => translations[language][key] || translations.en[key] || key;


  useEffect(() => {
    if (visibleStripAds.length < 2) return;
    // Reset the 30-second viewing window whenever a different ad is selected.
    const timer = window.setTimeout(() => {
      setStripAdIndex(index => (index + 1) % visibleStripAds.length);
    }, 30_000);
    return () => window.clearTimeout(timer);
  }, [visibleStripAds.length, stripAdIndex]);
  const categoryName = (name: string) => categoryTranslations[language][name] || name;

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    const result = catalogue.filter((p) => {
      const matchesSearch = !q || [p.name, p.category, p.seller].some((value) => value.toLowerCase().includes(q));
      const matchesCategory = activeCategory === "All" || p.category.toLowerCase() === activeCategory.toLowerCase();
      const matchesBusinessType = !activeBusinessType || (p.businessType || "").toLowerCase() === activeBusinessType;
      return matchesSearch && matchesCategory && matchesBusinessType;
    });
    if (sort === "price-low") result.sort((a, b) => a.price - b.price);
    if (sort === "price-high") result.sort((a, b) => b.price - a.price);
    if (sort === "rating") result.sort((a, b) => b.rating - a.rating);
    return result;
  }, [catalogue, search, activeCategory, activeBusinessType, sort]);

  useEffect(() => {
    let active = true;
    fetch("/api/products?limit=60", { cache: "no-store" })
      .then(async (response) => {
        if (!response.ok) throw new Error("Catalogue unavailable");
        return response.json();
      })
      .then((payload: { items?: Array<{ _id: string; name: string; category?: string; price: number; previousPrice?: number; currency?: string; rating?: number; reviews?: number; image?: string; images?: string[]; sellerName?: string; seller?: string; sellerBusinessType?: string; badge?: string; description?: string; sizes?: string[]; colors?: string[]; options?: Record<string,string[]>; stock?: number; sku?: string; brand?: string; warranty?: string; shippingInfo?: string; condition?: string; videoUrl?: string; promoVideoUrl?: string }>; source?: string }) => {
        if (!active || !Array.isArray(payload.items)) return;
        const validItems = payload.items.filter((item) => item && typeof item.name === "string" && typeof item.price === "number");
        if (validItems.length) {
          setCatalogue(validItems.map((item) => ({
            id: item._id,
            name: item.name,
            category: item.category || "General",
            price: item.price,
            rating: item.rating || 0,
            reviews: item.reviews || 0,
            image: item.image || "/icons/icon-512.svg",
            seller: item.sellerName || item.seller || "Marketplace seller",
            businessType: item.sellerBusinessType || "",
            badge: item.badge,
            previousPrice: item.previousPrice,
            images: Array.isArray(item.images) ? item.images.slice(0, 5) : undefined,
            description: item.description,
            sizes: Array.isArray(item.sizes) ? item.sizes : undefined,
            colors: Array.isArray(item.colors) ? item.colors : undefined,
            options: item.options,
            stock: item.stock,
            sku: item.sku,
            brand: item.brand,
            warranty: item.warranty,
            shippingInfo: item.shippingInfo,
            condition: item.condition,
            promoVideoUrl: item.promoVideoUrl || item.videoUrl
          })));
        }
        setCatalogueStatus(payload.source === "database" ? "database" : "preview");
      })
      .catch(() => { if (active) setCatalogueStatus("error"); });
    return () => { active = false; };
  }, []);

  useEffect(() => {
    try {
      const saved = window.localStorage.getItem("kejetia-market-cart");
      if (saved) {
        const parsed = JSON.parse(saved) as Record<string, number>;
        if (parsed && typeof parsed === "object") setCart(Object.fromEntries(Object.entries(parsed).filter(([, quantity]) => Number.isInteger(quantity) && quantity > 0)));
      }
    } catch { /* Ignore unavailable or invalid local cart data. */ }
    setCartReady(true);
  }, []);

  useEffect(() => {
    if (!cartReady) return;
    try { window.localStorage.setItem("kejetia-market-cart", JSON.stringify(cart)); } catch { /* Cart remains available for this session. */ }
  }, [cart, cartReady]);

  useEffect(() => {
    try {
      const saved = window.localStorage.getItem("kejetia-market-saved-products");
      if (saved) { const parsed: unknown = JSON.parse(saved); if (Array.isArray(parsed)) setWishlist(parsed.filter((id): id is string => typeof id === "string")); }
    } catch { /* Ignore invalid saved-product data. */ }
    setWishlistReady(true);
  }, []);
  useEffect(() => {
    if (!wishlistReady) return;
    try { window.localStorage.setItem("kejetia-market-saved-products", JSON.stringify(wishlist)); } catch { /* Saved items remain in this session. */ }
  }, [wishlist, wishlistReady]);
  const cartCount = Object.values(cart).reduce((sum, count) => sum + count, 0);
  const cartTotal = catalogue.reduce((sum, product) => sum + product.price * (cart[product.id] || 0), 0);

  const promoProducts = useMemo(() => {
    const unique = new Map(catalogue.map((product) => [product.id, product]));
    return Array.from(unique.values()).filter((product) => product.image);
  }, [catalogue]);

  useEffect(() => {
    if (!promoProducts.length) {
      setPromoOrder([]);
      setPromoIndex(0);
      return;
    }
    const ids = promoProducts.map((product) => product.id);
    for (let i = ids.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [ids[i], ids[j]] = [ids[j], ids[i]];
    }
    setPromoOrder(ids);
    setPromoIndex(0);
  }, [promoProducts]);

  const orderedPromoProducts = useMemo(() => {
    const ids = promoOrder.length ? promoOrder : promoProducts.map((product) => product.id);
    return ids
      .map((id) => promoProducts.find((product) => product.id === id))
      .filter((product): product is (typeof promoProducts)[number] => Boolean(product));
  }, [promoProducts, promoOrder]);

  const promoDotCount = Math.min(5, orderedPromoProducts.length);
  const promoDotTargets = Array.from(
    { length: promoDotCount },
    (_, index) => promoDotCount <= 1
      ? 0
      : Math.round(index * (orderedPromoProducts.length - 1) / (promoDotCount - 1))
  );
  const activePromoDotIndex = orderedPromoProducts.length <= 5
    ? promoIndex
    : Math.round(promoIndex * (promoDotTargets.length - 1) / Math.max(1, orderedPromoProducts.length - 1));

  useEffect(() => {
    if (orderedPromoProducts.length < 2) return;
    const timer = window.setInterval(() => {
      const nextIndex = (promoIndex + 1) % orderedPromoProducts.length;
      const stage = document.querySelector<HTMLElement>(".promo-ad-stage");
      const slide = stage?.querySelector<HTMLElement>(`[data-promo-index="${nextIndex}"]`);
      if (stage && slide) {
        stage.scrollTo({
          left: slide.offsetLeft - (stage.clientWidth - slide.clientWidth) / 2,
          behavior: "smooth"
        });
      }
      setPromoIndex(nextIndex);
    }, 5200);
    return () => window.clearInterval(timer);
  }, [orderedPromoProducts, promoIndex]);

  useEffect(() => {
    const stage = document.querySelector<HTMLElement>(".promo-ad-stage");
    const firstSlide = stage?.querySelector<HTMLElement>('[data-promo-index="0"]');
    if (stage && firstSlide) {
      stage.scrollTo({
        left: firstSlide.offsetLeft - (stage.clientWidth - firstSlide.clientWidth) / 2,
        behavior: "auto"
      });
    }
  }, [orderedPromoProducts]);

  async function addToCart(id: string) {
    const quantity = (cart[id] || 0) + 1;
    // Preview/sample products do not have MongoDB ObjectIds and should remain usable
    // in the device cart without being sent to the authenticated database API.
    if (!/^[a-f\\d]{24}$/i.test(id)) {
      setCart((current) => ({ ...current, [id]: (current[id] || 0) + 1 }));
      setNotice("Added to your cart on this device.");
      window.setTimeout(() => setNotice(""), 3000);
      return;
    }
    try {
      const response = await fetch("/api/cart", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ productId: id, quantity })
      });
      const payload = await response.json().catch(() => ({}));
      if (response.status === 401) {
        setCart((current) => ({ ...current, [id]: (current[id] || 0) + 1 }));
        setNotice("Added to your cart on this device. Sign in to sync across devices.");
        window.setTimeout(() => setNotice(""), 3000);
        return;
      }
      if (!response.ok) {
        setNotice(payload.error || "Unable to add this product to your cart.");
        return;
      }
      setCart((current) => ({ ...current, [id]: (current[id] || 0) + 1 }));
      setNotice("Added to your cart");
      window.setTimeout(() => setNotice(""), 2400);
    } catch {
      setNotice("The shopping service is temporarily unavailable.");
    }
  }

  function toggleWishlist(id: string) {
    setWishlist((current) => current.includes(id) ? current.filter((item) => item !== id) : [...current, id]);
  }

  useEffect(() => {
    const track = document.querySelector<HTMLElement>(".commercial-demo-track");
    if (!track || window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const timer = window.setInterval(() => {
      const firstCard = track.querySelector<HTMLElement>(".commercial-ad");
      if (!firstCard) return;
      const step = firstCard.getBoundingClientRect().width + 8;
      const atEnd = track.scrollLeft + track.clientWidth >= track.scrollWidth - 8;
      track.scrollTo({ left: atEnd ? 0 : track.scrollLeft + step, behavior: "smooth" });
    }, 3200);
    return () => window.clearInterval(timer);
  }, []);

  return (
    <main>
      <div className="top-strip">
        <div className="container strip-inner">
          <span className="strip-tagline"><Truck size={16} /> Shopping across Ghana, made easier</span>
          <Link className="strip-ad-carousel strip-ad-commercial" href="/shop" aria-label="Shop Kejetia Market Online Shopping Mall">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img className="strip-ad-media strip-commercial-image" src={commercialBanner} alt="Kejetia Market Online Shopping Mall commercial: everything you need, all in one place" />
            <span className="strip-ad-label">OFFICIAL COMMERCIAL</span>
            <span className="strip-ad-copy"><span className="strip-ad-brand">Kejetia Market Online Shopping Mall</span><small>Everything you need, all in one place</small></span>
          </Link>        </div>
      </div>

      <header className="header">
        <div className="container header-main">
          <a className="brand brand-logo-link" href="#" aria-label="Kejetia Market home">
            <img className="brand-logo" src="/assets/kejetia-market-logo.svg" alt="Kejetia Market — Online Shopping Mall" width="600" height="150" />
          </a>
          <div className="workspace-menu-row">
            <button className="icon-button workspace-menu-toggle" aria-label={mobileMenu ? "Close dashboard and workspace menu" : "Open dashboard and workspace menu"} aria-expanded={mobileMenu} onClick={() => setMobileMenu(!mobileMenu)}>{mobileMenu ? <X size={23} /> : <Menu size={25} strokeWidth={2.3} />}</button>
          </div>
          <form className="search-bar" onSubmit={(event) => { event.preventDefault(); document.getElementById("products")?.scrollIntoView({ behavior: "smooth" }); }}>
            <Search size={19} />
            <input value={search} onChange={(event) => setSearch(event.target.value)} placeholder={t("searchPlaceholder")} aria-label={t("searchPlaceholder")} />
            {search && <button className="clear-search" type="button" aria-label="Clear search" onClick={() => setSearch("")}><X size={16} /></button>}
            <button type="submit">{t("search")}</button>
          </form>
          <div className="language-picker">
            <label htmlFor="language-select">{t("language")}</label>
            <select id="language-select" value={language} onChange={(event) => setLanguage(event.target.value as Language)} aria-label={t("language")}>
              {languageOptions.map((option) => <option key={option.value} value={option.value}>{option.label}</option>)}
            </select>
          </div>
          <div className="header-actions">
            <Link className="header-action account-header-action" href="/account">{profilePhotoUrl ? <img className="header-profile-photo" src={profilePhotoUrl} alt="Your profile" /> : <UserRound />}<span>{firstName || t("account")}</span></Link>
            <div className="notification-wrap"><button type="button" className="header-action notification-trigger" aria-label="Notifications" aria-expanded={notificationsOpen} onClick={() => setNotificationsOpen(v => !v)}><Bell /><span>Notifications</span></button>{notificationsOpen && <div className="notification-panel" role="dialog" aria-label="Notifications"><div className="notification-panel-heading"><strong>Notifications</strong><button type="button" aria-label="Close notifications" onClick={() => setNotificationsOpen(false)}><X size={17}/></button></div><div className="notification-section-title">Messages</div><div className="notification-item"><span className="notification-dot"/><div><strong>Messages from Kejetia</strong><p>Seller and customer-service messages will appear here when available.</p><Link href="/help" onClick={() => setNotificationsOpen(false)}>Open help centre</Link></div></div><div className="notification-section-title">Order updates</div><div className="notification-item"><span className="notification-dot"/><div><strong>Payments and deliveries</strong><p>Order confirmations, payment status, dispatch details and delivery updates will appear here.</p><Link href="/orders" onClick={() => setNotificationsOpen(false)}>Track my orders</Link></div></div><div className="notification-section-title">System notifications</div><div className="notification-item"><span className="notification-dot system-dot"/><div><strong>Account and platform alerts</strong><p>Important account security notices, service announcements and platform updates will appear here.</p><Link href="/account" onClick={() => setNotificationsOpen(false)}>View account</Link></div></div><div className="notification-panel-footer">You will see updates here when notifications are available.</div></div>}</div>
            <div className="saved-wrap"><button type="button" className="header-action wishlist-head" aria-label="Saved items" aria-expanded={savedOpen} onClick={() => setSavedOpen(v => !v)}><Heart /><span>{t("saved")}</span>{wishlist.length > 0 && <i>{wishlist.length}</i>}</button>{savedOpen && <div className="saved-panel" role="dialog" aria-label="Saved items"><div className="saved-panel-heading"><strong>Saved items ({wishlist.length})</strong><button type="button" aria-label="Close saved items" onClick={() => setSavedOpen(false)}><X size={17}/></button></div>{wishlist.length === 0 ? <div className="saved-empty"><Heart size={28}/><strong>No saved items yet</strong><p>Tap the heart on a product to keep it here.</p><button type="button" onClick={() => {setSavedOpen(false);document.getElementById("products")?.scrollIntoView({behavior:"smooth"});}}>Explore products</button></div> : <div className="saved-items-list">{wishlist.map(id => {const product=catalogue.find(item=>item.id===id); if(!product)return null; return <div className="saved-product" key={id}><button type="button" className="saved-product-main" onClick={()=>{setSelectedProduct(product);setSavedOpen(false);}}><img src={product.image} alt={product.name}/><span><strong>{product.name}</strong><b>{ghanaCedis(product.price)}</b></span></button><button type="button" className="saved-remove" onClick={()=>toggleWishlist(id)} aria-label={`Remove ${product.name} from saved items`}><X size={16}/></button></div>;})}</div>}<div className="saved-panel-footer"><Link href="/account" onClick={()=>setSavedOpen(false)}>Manage your account</Link></div></div>}</div>
            <Link className="header-action bag-action" href="/cart" aria-label="Shopping cart"><span className="bag-icon"><ShoppingCart />{cartCount > 0 && <i>{cartCount}</i>}</span><span>{t("bag")}</span></Link>
          </div>
        </div>
        <div className={`nav-wrap ${mobileMenu ? "nav-open" : ""}`}>
          <nav className="container category-nav" aria-label="Main navigation">
            <a href="#products">{t("todaysFinds")}</a><a href="#deals">{t("deals")}</a><a href="#sellers">{t("localSellers")}</a><a href="#new">{t("newArrivals")}</a>
            <Link href="/seller" className="sell-nav"><Store size={15} /> {t("startSelling")} <ArrowUpRight size={14} /></Link>
          </nav>
        </div>
        {mobileMenu && <div className="workspace-menu-panel" role="dialog" aria-label="Dashboard and workspace menu">
          <div className="workspace-menu-heading"><span className="section-kicker">KEJETIA WORKSPACE</span><button type="button" className="icon-button" aria-label="Close menu" onClick={() => setMobileMenu(false)}><X size={18}/></button></div>
          <Link href="/account" onClick={() => setMobileMenu(false)}><UserRound size={17}/> Profile & account management</Link>
          <Link href="/workspace" onClick={() => setMobileMenu(false)}><ShoppingBag size={17}/> Workspace overview</Link>
          <Link href="/settings" onClick={() => setMobileMenu(false)}><ShieldCheck size={17}/> Settings & security</Link>
          <Link href="/orders" onClick={() => setMobileMenu(false)}><PackageCheck size={17}/> Track my orders</Link>
          <Link href="/seller" onClick={() => setMobileMenu(false)}><Store size={17}/> Seller workspace</Link>
          <Link href="/advertise" onClick={() => setMobileMenu(false)}><Sparkles size={17}/> Advertise with us</Link>
          <Link href="/seller" onClick={() => setMobileMenu(false)}><Store size={17}/> Sell on Kejetia</Link>
          <Link href="/privacy" onClick={() => setMobileMenu(false)}><ShieldCheck size={17}/> Privacy policy</Link>
          <Link href="/terms" onClick={() => setMobileMenu(false)}><PackageCheck size={17}/> Terms & conditions</Link>
          
          <Link href="/help" onClick={() => setMobileMenu(false)}><Headphones size={17}/> Help centre & support</Link>
        </div>}
      </header>

      <section className="promo-ad-panel" aria-label="Kejetia Market promotional advertising" aria-live="polite">
        <div className="promo-ad-topline">
          <span><Sparkles size={13} /> KEJETIA MARKET PROMOTIONS</span>
          <Link href="/advertise">Advertise your product <ArrowUpRight size={13} /></Link>
        </div>
        <div
          className="promo-ad-stage"
          aria-label="Featured product promotions. Swipe horizontally to browse."
          onTouchStart={(event) => { promoTouchStartX.current = event.touches[0]?.clientX ?? null; }}
          onTouchEnd={(event) => {
            const startX = promoTouchStartX.current;
            const endX = event.changedTouches[0]?.clientX;
            promoTouchStartX.current = null;
            if (startX === null || endX === undefined || Math.abs(endX - startX) < 35 || !orderedPromoProducts.length) return;
            const nextIndex = endX < startX
              ? Math.min(orderedPromoProducts.length - 1, promoIndex + 1)
              : Math.max(0, promoIndex - 1);
            const stage = event.currentTarget;
            const slide = stage.querySelector<HTMLElement>(`[data-promo-index="${nextIndex}"]`);
            if (slide) stage.scrollTo({ left: slide.offsetLeft - (stage.clientWidth - slide.clientWidth) / 2, behavior: "smooth" });
            setPromoIndex(nextIndex);
          }}
          onScroll={(event) => {
            const stage = event.currentTarget;
            const stageCenter = stage.scrollLeft + stage.clientWidth / 2;
            let nearestIndex = 0;
            let nearestDistance = Number.POSITIVE_INFINITY;
            stage.querySelectorAll<HTMLElement>("[data-promo-index]").forEach((slide) => {
              const distance = Math.abs(slide.offsetLeft + slide.clientWidth / 2 - stageCenter);
              if (distance < nearestDistance) {
                nearestDistance = distance;
                nearestIndex = Number(slide.dataset.promoIndex || 0);
              }
            });
            setPromoIndex((current) => current === nearestIndex ? current : nearestIndex);
          }}
        >
          {orderedPromoProducts.length ? orderedPromoProducts.map((product, index) => {
            const discount = product.previousPrice && product.previousPrice > product.price
              ? Math.round((1 - product.price / product.previousPrice) * 100)
              : 0;
            return (
              <button
                type="button"
                className={`promo-ad-slide${index === promoIndex ? " is-active" : ""}`}
                key={product.id}
                data-promo-index={index}
                onClick={() => {
                  setSelectedProduct(product as typeof product & {images?:string[];description?:string;sizes?:string[];colors?:string[];options?:Record<string,string[]>;stock?:number;sku?:string;brand?:string;warranty?:string;shippingInfo?:string;condition?:string});
                  setActivePhoto(0);
                  setSelectedSize("");
                  setSelectedColor("");
                }}
                aria-label={`View promoted product: ${product.name}`}
              >
                <span className="promo-ad-copy">
                  <small>FEATURED ON KEJETIA MARKET</small>
                  <strong>{discount ? `Save ${discount}%` : "Featured find"}</strong>
                  <b>{product.name}</b>
                  <span>Limited-time marketplace offer</span>
                  <em>{ghanaCedis(product.price)} {product.previousPrice && product.previousPrice > product.price ? <del>{ghanaCedis(product.previousPrice)}</del> : null}</em>
                  <i>Shop now <ArrowRight size={15}/></i>
                </span>
                <span className="promo-ad-product-image">
                  {(product as typeof product & { promoVideoUrl?: string }).promoVideoUrl ? <video src={(product as typeof product & { promoVideoUrl?: string }).promoVideoUrl} aria-label={`${product.name} promotional video, muted, maximum 15 seconds`} autoPlay muted playsInline preload="metadata" onLoadedMetadata={(event) => { const video = event.currentTarget; if (video.duration > 15) video.currentTime = 0; }} onTimeUpdate={(event) => { const video = event.currentTarget; if (video.currentTime >= 15) { video.pause(); video.currentTime = 0; } }} /> : <img src={product.image} alt={product.name} />}
                </span>
              </button>
            );
          }) : <div className="promo-grid-empty">Discover promoted products from Kejetia sellers as they become available.</div>}
        </div>
        <div className="promo-ad-dots" aria-label="Promotion slides">
          {promoDotTargets.map((targetIndex, dotIndex) => {
            const product = orderedPromoProducts[targetIndex];
            if (!product) return null;
            return <button type="button" key={`${product.id}-dot`} className={dotIndex === activePromoDotIndex ? "active" : ""} aria-label={`Show promotion ${targetIndex + 1}: ${product.name}`} aria-current={dotIndex === activePromoDotIndex ? "true" : undefined} onClick={() => {
              const stage = document.querySelector<HTMLElement>(".promo-ad-stage");
              const slide = stage?.querySelector<HTMLElement>(`[data-promo-index="${targetIndex}"]`);
              if (stage && slide) stage.scrollTo({
                left: slide.offsetLeft - (stage.clientWidth - slide.clientWidth) / 2,
                behavior: "smooth"
              });
              setPromoIndex(targetIndex);
            }} />;
          })}
        </div>
      </section>

      <section className="commercial-demo container" aria-label="Commercial advertising carousel">
        <div className="commercial-demo-heading"><div><span>SPONSORED</span><h2>Brands you may love</h2></div><Link href="/advertise">Advertise with us <ArrowUpRight size={14}/></Link></div>
        <div className="commercial-demo-track">
          <article className="commercial-ad commercial-ad-mtn"><div className="commercial-ad-top"><span className="commercial-ad-brand">MTN</span><span className="commercial-ad-label">SPONSORED</span></div><div className="commercial-ad-copy"><small>STAY CONNECTED</small><h3>More connection.<br/>More possibilities.</h3></div><span className="commercial-ad-cta">Explore campaign ↗</span></article>
          <article className="commercial-ad commercial-ad-nasco"><div className="commercial-ad-top"><span className="commercial-ad-brand">NASCO</span><span className="commercial-ad-label">SPONSORED</span></div><div className="commercial-ad-copy"><small>MADE FOR YOUR HOME</small><h3>Everyday living,<br/>made better.</h3></div><span className="commercial-ad-cta">Discover more ↗</span></article>
          <article className="commercial-ad commercial-ad-kabfam"><div className="commercial-ad-top"><span className="commercial-ad-brand">KABFAM</span><span className="commercial-ad-label">SPONSORED</span></div><div className="commercial-ad-copy"><small>YOUR BRAND. YOUR MOMENT.</small><h3>Bring your next<br/>big idea to market.</h3></div><span className="commercial-ad-cta">View campaign ↗</span></article>
        </div>
      </section>

      <section className="category-rail" aria-label="Quick shop by category">
        <div className="category-rail-inner">
          <span className="category-rail-title">Shop by category</span>
          <button type="button" className="category-rail-arrow" aria-label="Scroll categories backward" onClick={() => document.getElementById("category-rail-track")?.scrollBy({left:-240,behavior:"smooth"})}>‹</button>
          <div id="category-rail-track" className="category-rail-track">
            <button className={activeCategory === "All" ? "category-rail-card active" : "category-rail-card"} onClick={() => {setActiveCategory("All");document.getElementById("products")?.scrollIntoView({behavior:"smooth"});}}>All products</button>
            {categories.map((category) => { const Icon = iconMap[category.icon] || ShoppingBag; return <button key={"rail-"+category.name} className={activeCategory === category.name ? "category-rail-card active" : "category-rail-card"} onClick={() => {setActiveCategory(activeCategory === category.name ? "All" : category.name);document.getElementById("products")?.scrollIntoView({behavior:"smooth"});}}><Icon size={17}/><span>{categoryName(category.name)}</span></button>; })}
          </div>
          <button type="button" className="category-rail-arrow" aria-label="Scroll categories forward" onClick={() => document.getElementById("category-rail-track")?.scrollBy({left:240,behavior:"smooth"})}>›</button>
        </div>
      </section>

      <section className="hero container">
        <div className="hero-copy">
          <div className="eyebrow"><span className="eyebrow-dot" /> YOUR MARKETPLACE, REIMAGINED</div>
          <h1>{t("heroLine1")}<br /><em>{t("heroLine2")}</em><br />{t("heroLine3")}</h1>
          <p>Discover everyday essentials, new favourites and local brands — all in one place.</p>
          <div className="hero-buttons"><a className="button button-primary" href="#products">{t("explore")} <ArrowRight size={17} /></a><a className="text-link" href="#sell">{t("sellPrompt")} <ArrowUpRight size={15} /></a></div>
          <div className="hero-proof"><span><ShieldCheck size={17} /> Shop with confidence</span><span><CreditCard size={17} /> Convenient checkout</span></div>
        </div>
        <div className="hero-art">
          <div className="hero-stamp">MADE FOR<br /><b>EVERYDAY</b><br />DISCOVERY <Sparkles size={15} /></div>
          <div className="hero-photo hero-photo-main"><img src="https://images.unsplash.com/photo-1441986300917-64674bd600d8?auto=format&fit=crop&w=1200&q=90" alt="Bright modern retail shop" /></div>
          <div className="hero-photo hero-photo-small"><img src="https://images.unsplash.com/photo-1542838132-92c53300491e?auto=format&fit=crop&w=600&q=85" alt="Fresh market produce" /></div>
          <div className="hero-note"><span className="note-check"><BadgeCheck size={18} /></span><span><b>More choice, one place</b><small>From sellers near you</small></span></div>
          <div className="hero-sparkle sparkle-one">✳</div><div className="hero-sparkle sparkle-two">✳</div>
        </div>
      </section>

      {catalogue.length > 0 && <section className="spotlight-section container" aria-label="Marketplace product spotlight">
        <div className="spotlight-heading">
          <div><span className="section-kicker"><Sparkles size={13}/> KEJETIA SPOTLIGHT</span><h2>Worth a closer look</h2><p>Discover products available from marketplace sellers.</p></div>
          <a href="#products" className="section-link">Explore all <ArrowRight size={16}/></a>
        </div>
        <div className="spotlight-viewport">
          <div className="spotlight-track">
            {[...catalogue.slice(0,8), ...catalogue.slice(0,8)].map((product,index) => <button className="spotlight-card" key={product.id+"-spotlight-"+index} onClick={()=>{setSelectedProduct(product as typeof product & {images?:string[];description?:string;sizes?:string[];colors?:string[];options?:Record<string,string[]>;stock?:number;sku?:string;brand?:string;warranty?:string;shippingInfo?:string;condition?:string});setActivePhoto(0);setSelectedSize("");setSelectedColor("");}} aria-label={`View ${product.name}`}>
              <span className="spotlight-image"><img src={product.image} alt="" loading="lazy"/>{product.badge && <i>{product.badge}</i>}</span>
              <span className="spotlight-card-info"><span className="spotlight-card-title"><b>{product.name}</b><button type="button" className={`spotlight-save ${wishlist.includes(product.id) ? "is-saved" : ""}`} aria-label={wishlist.includes(product.id) ? "Remove from saved items" : "Save product"} onClick={(event)=>{event.stopPropagation();toggleWishlist(product.id);}}><Heart size={15} fill={wishlist.includes(product.id) ? "currentColor" : "none"}/></button></span><span className="spotlight-rating"><Star size={13} fill="currentColor"/> {(product.rating||0).toFixed(1)} <small>({product.reviews||0})</small></span><strong>{ghanaCedis(product.price)}</strong><span className="spotlight-view">View product <ArrowRight size={13}/></span><span role="button" tabIndex={0} className="spotlight-add" onClick={(event)=>{event.stopPropagation();void addToCart(product.id);}} onKeyDown={(event)=>{if(event.key==="Enter"||event.key===" "){event.preventDefault();event.stopPropagation();void addToCart(product.id);}}}><ShoppingCart size={13}/> {cart[product.id] ? `Add to cart · ${cart[product.id]} in cart` : "Add to cart"}</span></span>
            </button>)}
          </div>
        </div>
      </section>}

      <section className="benefit-row container" aria-label="Marketplace benefits">
        <div><span className="benefit-icon"><ShieldCheck /></span><span><b>A better way to shop</b><small>Seller and product transparency</small></span></div>
        <div><span className="benefit-icon"><Truck /></span><span><b>Delivery options</b><small>Details at checkout</small></span></div>
        <div><span className="benefit-icon"><CreditCard /></span><span><b>Flexible payments</b><small>Payment options as available</small></span></div>
        <div><span className="benefit-icon"><Headphones /></span><span><b>Here to help</b><small>Support when you need it</small></span></div>
      </section>

      <section id="deals" className="deal-banner">
        <div className="container deal-inner"><div><span className="deal-tag"><Clock3 size={13} /> THE EVERYDAY EDIT</span><h2>Little upgrades.<br /><em>Lovely prices.</em></h2><p>Find something useful, beautiful or just a little unexpected.</p><a href="#products" className="button button-light">Shop the edit <ArrowRight size={16} /></a></div><div className="deal-orbit"><span className="orbit-word">GOOD<br />THINGS</span><img src="https://images.unsplash.com/photo-1523275335684-37898b6baf30?auto=format&fit=crop&w=700&q=90" alt="Minimal watch product" /><span className="orbit-dot" /></div><span className="deal-decoration">K.</span></div>
      </section>

      <section id="products" className="section container product-section">
        <div className="section-head"><div><span className="section-kicker">{t("productEyebrow")}</span><h2>{t("productHeading")}</h2><p>{t("productDescription")}</p>{catalogueStatus === "preview" && <small className="catalogue-note">Preview catalogue · connect MongoDB for live seller listings</small>}{catalogueStatus === "error" && <small className="catalogue-note">Catalogue service unavailable · showing available preview products</small>}</div><div className="product-controls"><span>{filtered.length} {t("items")}</span><label htmlFor="filter-business-type">Seller type <select id="filter-business-type" value={activeBusinessType} onChange={(event) => setActiveBusinessType(event.target.value)}><option value="">All business types</option><option value="retail">Retail</option><option value="wholesale">Wholesale</option><option value="suppliers">Suppliers</option><option value="manufacturers">Manufacturers</option></select></label><label htmlFor="sort-products">{t("sortBy")} <select id="sort-products" value={sort} onChange={(event) => setSort(event.target.value)}><option value="featured">{t("featured")}</option><option value="rating">{t("topRated")}</option><option value="price-low">{t("priceLow")}</option><option value="price-high">{t("priceHigh")}</option></select></label></div></div>
        <div className="active-filters">{activeCategory !== "All" && <button onClick={() => setActiveCategory("All")}>{activeCategory} <X size={13} /></button>}{activeBusinessType && <button onClick={() => setActiveBusinessType("")}>{businessTypeLabels[activeBusinessType as SellerBusinessType] || activeBusinessType} <X size={13} /></button>}{search && <button onClick={() => setSearch("")}>Search: {search} <X size={13} /></button>}</div>
        {filtered.length ? <div className="product-grid">
          {filtered.map((product) => {
          const productRecord = product as typeof product & { images?: string[]; description?: string; sizes?: string[]; colors?: string[]; options?: Record<string,string[]>; stock?: number; sku?: string; brand?: string; warranty?: string; shippingInfo?: string; condition?: string };
          
          return <article key={product.id} className="product-card" role="button" tabIndex={0} aria-label={`View details for ${product.name}`} onClick={() => { setSelectedProduct(productRecord); setActivePhoto(0); setSelectedSize(""); setSelectedColor(""); }} onKeyDown={(event) => { if(event.key === "Enter" || event.key === " "){ event.preventDefault(); setSelectedProduct(productRecord); setActivePhoto(0); setSelectedSize(""); setSelectedColor(""); } }}>
            <div className="product-image"><img src={product.image} alt={product.name} loading="lazy" />{product.badge && <span className="product-badge">{product.badge}</span>}<button className={`heart-button ${wishlist.includes(product.id) ? "is-saved" : ""}`} aria-label={wishlist.includes(product.id) ? "Remove from saved items" : "Save product"} onClick={(event) => { event.stopPropagation(); toggleWishlist(product.id); }}><Heart size={18} fill={wishlist.includes(product.id) ? "currentColor" : "none"} /></button></div>
            <div className="product-info"><span className="product-category">{product.category}</span><h3>{product.name}</h3><div className="rating"><Star size={14} fill="currentColor" /> <b>{product.rating.toFixed(1)}</b> <span>({product.reviews})</span></div><div className="product-price"><b>{ghanaCedis(product.price)}</b>{product.previousPrice && <del>{ghanaCedis(product.previousPrice)}</del>}</div><small className="seller-name"><Store size={12} /> {product.seller}</small><button type="button" className="product-card-add" disabled={typeof productRecord.stock === "number" && productRecord.stock < 1} onClick={(event) => { event.stopPropagation(); const hasVariants = Boolean((productRecord.sizes?.length || productRecord.options?.size?.length || productRecord.colors?.length || productRecord.options?.color?.length)); if (hasVariants) { setSelectedProduct(productRecord); setActivePhoto(0); setSelectedSize(""); setSelectedColor(""); } else { void addToCart(product.id); } }}><ShoppingCart size={16} />{typeof productRecord.stock === "number" && productRecord.stock < 1 ? "Out of stock" : cart[product.id] ? `Add another · ${cart[product.id]} in cart` : "Add to cart"}</button></div>
          </article>;
        })}
        </div> : <div className="empty-state"><Search size={30} /><h3>{t("noMatches")}</h3><p>{t("tryAnother")}</p><button className="button button-primary" onClick={() => { setSearch(""); setActiveCategory("All"); setActiveBusinessType(""); }}>{t("showAll")}</button></div>}
      </section>

      {selectedProduct && (() => {
        const detail = selectedProduct;
        const photos = (detail.images?.length ? detail.images : [detail.image]).filter(Boolean).slice(0,5);
        const reviewItems = reviewsByProduct[detail.id] || [];
        const sizes = detail.sizes || detail.options?.size || [];
        const colors = detail.colors || detail.options?.color || [];
        return <div className="product-modal-backdrop" role="presentation" onClick={() => setSelectedProduct(null)}>
          <section className="product-modal" role="dialog" aria-modal="true" aria-label={detail.name} onClick={(event) => event.stopPropagation()}>
            <button className="product-modal-close" onClick={() => setSelectedProduct(null)} aria-label="Close product details"><X /></button>
            <div className="detail-grid">
              <div className="detail-gallery"><div className="detail-main-image"><img src={photos[Math.min(activePhoto, photos.length-1)] || detail.image} alt={detail.name} /></div>
                {photos.length>1 && <div className="detail-thumbnails">{photos.map((photo,index)=><button className={activePhoto===index?"active":""} key={photo+index} onClick={()=>setActivePhoto(index)} aria-label={`View product photo ${index+1}`}><img src={photo} alt={`${detail.name} photo ${index+1}`}/></button>)}</div>}
                <p className="detail-photo-caption">Photo {Math.min(activePhoto+1,photos.length)} of {photos.length} · Up to 5 product photos</p>
              </div>
              <div className="detail-summary"><span className="product-category">{detail.category}</span><h2>{detail.name}</h2><p className="detail-seller"><Store size={15}/> Sold by {detail.seller}</p>
                <div className="detail-rating"><Star size={18} fill="currentColor"/><b>{(detail.rating||0).toFixed(1)}/5</b><span>{detail.reviews||0} ratings/reviews</span><a href="#detail-reviews">Read reviews</a></div>
                <div className="detail-price">{ghanaCedis(detail.price)} {detail.previousPrice && <del>{ghanaCedis(detail.previousPrice)}</del>}</div>
                {detail.badge && <span className="detail-badge">{detail.badge}</span>}
                <p className="detail-description">{detail.description || "Product description has not been provided by the seller yet. Contact the seller for more product specifications before ordering."}</p>
                {sizes.length>0 && <fieldset className="variant-field"><legend>Choose size</legend><div className="variant-options">{sizes.map((size:string)=><button type="button" className={selectedSize===size?"selected":""} key={size} onClick={()=>setSelectedSize(size)}>{size}</button>)}</div></fieldset>}
                {colors.length>0 && <fieldset className="variant-field"><legend>Choose colour</legend><div className="variant-options">{colors.map((color:string)=><button type="button" className={selectedColor===color?"selected":""} key={color} onClick={()=>setSelectedColor(color)}>{color}</button>)}</div></fieldset>}
                <div className="detail-facts"><span><b>Availability</b>{typeof detail.stock==="number"?(detail.stock>0?`${detail.stock} in stock`:"Currently out of stock"):"Check availability with seller"}</span><span><b>Condition</b>{detail.condition||"Seller specified"}</span><span><b>SKU</b>{detail.sku||"Not provided"}</span><span><b>Warranty</b>{detail.warranty||"As stated by seller"}</span><span><b>Delivery</b>{detail.shippingInfo||"Options and fees shown at checkout"}</span></div>
                <button className="button button-primary detail-add" disabled={typeof detail.stock==="number" && detail.stock<1} onClick={()=>{ if(sizes.length&&!selectedSize){setNotice("Choose a size first.");return;} if(colors.length&&!selectedColor){setNotice("Choose a colour first.");return;} void addToCart(detail.id); }}>{typeof detail.stock==="number"&&detail.stock<1?"Out of stock":"Add to cart"} <ShoppingCart size={17}/></button>
                <button className="detail-save" onClick={()=>toggleWishlist(detail.id)}><Heart size={16} fill={wishlist.includes(detail.id)?"currentColor":"none"}/>{wishlist.includes(detail.id)?"Saved to wishlist":"Save to wishlist"}</button>
              </div>
            </div>
            <div id="detail-reviews" className="detail-reviews"><div className="section-head"><div><span className="section-kicker">CUSTOMER FEEDBACK</span><h3>Ratings & reviews</h3><p>{(detail.rating||0).toFixed(1)} out of 5 · {detail.reviews||0} existing ratings/reviews</p></div></div>
              {reviewItems.length===0 && <p className="review-note">No written reviews are available in this session yet. Product ratings shown above reflect the catalogue record.</p>}
              {reviewItems.map((review,index)=><article className="review-entry" key={detail.id+"review"+index}><div><span className="review-stars">{"★".repeat(review.rating)}{"☆".repeat(5-review.rating)}</span><small>{review.date}</small></div><p>{review.text}</p></article>)}
              <form className="review-form" onSubmit={(event)=>{event.preventDefault();if(!reviewText.trim())return;setReviewsByProduct(current=>({...current,[detail.id]:[{rating:reviewRating,text:reviewText.trim(),date:new Date().toLocaleDateString()},...(current[detail.id]||[])]}));setReviewText("");setReviewRating(5);}}>
                <b>Share your feedback</b><label>Rating <select value={reviewRating} onChange={(event)=>setReviewRating(Number(event.target.value))}>{[5,4,3,2,1].map(n=><option key={n} value={n}>{n} star{n>1?"s":""}</option>)}</select></label><textarea rows={3} maxLength={1500} value={reviewText} onChange={(event)=>setReviewText(event.target.value)} placeholder="What should other shoppers know about this product?"/><button className="button button-primary" type="submit">Add review</button><small>Reviews added here are a local preview and are not yet saved to a customer account.</small>
              </form>
            </div>
          </section>
        </div>;
      })()}
      <section id="sell" className="seller-cta container">
        <div className="seller-illustration"><div className="seller-circle"><Store size={60} strokeWidth={1.3} /></div><span className="seller-star">✳</span><span className="seller-square" /></div>
        <div className="seller-copy"><span className="section-kicker">YOUR SHOP STARTS HERE</span><h2>Got good things<br />to share with the world?</h2><p>Bring your products to Kejetia Market. Build your storefront, reach more customers and grow your business.</p><Link className="button button-dark" href="/seller">Start selling on Kejetia <ArrowUpRight size={17} /></Link><small>Seller applications are reviewed before inventory can be published.</small></div>
      </section>

      <section className="trust-strip"><div className="container trust-inner"><div><PackageCheck /><span><b>Clear product details</b><small>Know what you&apos;re buying</small></span></div><div><BadgeCheck /><span><b>Seller transparency</b><small>Shop with more context</small></span></div><div><ShieldCheck /><span><b>Safety by design</b><small>Trust and security matter</small></span></div></div></section>

      <footer id="help" className="footer"><div className="container footer-main footer-modern"><div className="footer-brand"><Link className="brand brand-footer footer-legacy-brand" href="/" aria-label="Kejetia Market Online Shopping Mall home"><img className="footer-brand-logo" src="/assets/kejetia-market-logo-footer.svg" alt="Kejetia Market Online Shopping Mall" width="600" height="150" /></Link><p>Kejetia Market Online Shopping Mall — good finds, great prices and new discoveries.</p><div className="footer-region">Designed in Ghana <span>✳</span> Ready to grow</div></div><nav className="footer-column" aria-label="Customer care"><b>Customer care</b><Link href="/help">Help centre</Link><Link href="/orders">Track my orders</Link><Link href="/returns">Returns &amp; refunds</Link><a href="mailto:support@kejetiaonlinemall.com">Contact support</a></nav><nav className="footer-column" aria-label="Sell with us"><b>Sell with us</b><Link href="/advertise">Company advertising</Link><Link href="/seller">Open a seller shop</Link><Link href="/seller-guide">Seller guide</Link><Link href="/seller-policies">Seller policies</Link></nav><nav className="footer-column" aria-label="Legal and preferences"><b>Legal &amp; preferences</b><Link href="/privacy">Privacy notice</Link><Link href="/terms">Terms and conditions</Link><Link href="/cookies">Cookie preferences</Link><Link href="/settings">Preferences</Link></nav></div><div className="container footer-bottom"><span>© {new Date().getFullYear()} Kejetia Market Online Shopping Mall. All rights reserved.</span><div className="footer-bottom-links"><Link href="/workspace">Workspace</Link><Link href="/legal#seller-agreement">Seller agreement</Link></div></div></footer>

      <Link href="/cart" className={`floating-cart-summary ${cartCount > 0 ? "has-items" : ""}`} aria-label={`Open cart: ${cartCount} items, total ${ghanaCedis(cartTotal)}`}><span className="floating-cart-icon"><ShoppingCart size={22}/><i>{cartCount}</i></span><span className="floating-cart-total">{ghanaCedis(cartTotal)}</span><span className="floating-cart-label">View cart</span></Link>
      {notice && <div role="status" className="toast"><span>{notice}</span><button aria-label="Dismiss message" onClick={() => setNotice("")}><X size={16} /></button></div>}
      <div className="mobile-bottom-nav"><a href="#"><ShoppingBag /><span>Home</span></a><a href="#categories"><Menu /><span>Categories</span></a><Link href="/cart"><ShoppingCart /><span>Cart {cartCount > 0 ? `(${cartCount})` : ""}</span></Link><Link href="/account"><UserRound /><span>Account</span></Link></div>
    </main>
  );
}
