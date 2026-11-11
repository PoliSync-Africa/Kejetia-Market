"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import Image from "next/image";
import {
  ArrowRight, ArrowUpRight, BadgeCheck, Bell, Bike, Building2,
  Clock3, CreditCard, ChevronDown, Headphones, Heart, Lamp, Laptop, Menu, Mic, ImagePlus, LoaderCircle, Volume2, Send, MessageCircle,
  PackageCheck, Search, SlidersHorizontal, ShieldCheck, Shirt, ShoppingBag, ShoppingBasket,
  Smartphone, Sparkles, Star, Store, Truck, UserRound, LogIn, X, ShoppingCart, Settings, CircleHelp, Flag, Accessibility, LogOut
} from "lucide-react";
import { categories } from "@/data/products";
import type { Product } from "@/data/products";
import MarketplaceImage from "@/components/MarketplaceImage";
import { getPromotionLabel } from "@/lib/product-pricing";

const iconMap: Record<string, typeof Smartphone> = {
  smartphone: Smartphone, shirt: Shirt, lamp: Lamp, laptop: Laptop, sparkles: Sparkles,
  "shopping-basket": ShoppingBasket, refrigerator: PackageCheck, bike: Bike,
  baby: Heart, car: Truck, book: PackageCheck, "health-beauty": Sparkles,
  "pet-supplies": Heart, "office-supplies": Laptop, "jewelry-watches": Clock3,
  "garden-outdoors": Bike, furniture: Lamp, "food-drinks": ShoppingBasket
};

type Language = "en" | "tw" | "fr";

const translations: Record<Language, Record<string, string>> = {
  en: {
    searchPlaceholder:"Search products, brands and more...", search:"Search", account:"Account", saved:"Saved", bag:"Cart", language:"Language",
    shopByCategory:"Shop by category", todaysFinds:"Today's finds", deals:"Deals & offers", localSellers:"Local sellers", newArrivals:"New arrivals", advertise:"Advertise",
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
type MarketplacePromotion = { type?: string; status?: string; startsAt?: string | Date | null; endsAt?: string | Date | null };
type MarketplaceProduct = Product & { brand?: string; businessType?: string; stock?: number; storeName?: string; discountPercent?: number; promotion?: MarketplacePromotion; sellerBusinessVerified?: boolean };

type ProductPricing = { price: number; listPrice: number; discountPercent: number; hasDiscount: boolean };



const activePromotionLabel = (promotion?: MarketplacePromotion): string | null => {
  if (!promotion?.type || (promotion.status && promotion.status !== "active")) return null;
  const now = Date.now();
  const startsAt = promotion.startsAt ? new Date(promotion.startsAt).getTime() : null;
  const endsAt = promotion.endsAt ? new Date(promotion.endsAt).getTime() : null;
  // A promotion without both valid dates must not remain visible indefinitely.
  if (startsAt === null || endsAt === null) return null;
  if (!Number.isFinite(startsAt) || startsAt > now) return null;
  if (!Number.isFinite(endsAt) || endsAt <= now) return null;
  return getPromotionLabel(promotion.type);
};

const productPricing = (product: MarketplaceProduct): ProductPricing => {
  const currentPrice = Number.isFinite(product.price) ? Math.max(0, product.price) : 0;
  const previousPrice = typeof product.previousPrice === "number" && product.previousPrice > currentPrice ? product.previousPrice : currentPrice;
  // Respect an already reduced catalogue/promotion price; otherwise apply the seller discount.
  const sellerPercent = Number.isFinite(product.discountPercent) && (product.discountPercent || 0) > 0 && (product.discountPercent || 0) < 100 ? product.discountPercent || 0 : 0;
  const price = previousPrice > currentPrice ? currentPrice : Math.round(currentPrice * (1 - sellerPercent / 100) * 100) / 100;
  const listPrice = previousPrice > currentPrice ? previousPrice : currentPrice;
  const discountPercent = listPrice > price ? Math.round((1 - price / listPrice) * 100) : 0;
  return { price, listPrice, discountPercent, hasDiscount: discountPercent > 0 };
};

const ghanaCedis = (value: number) =>
  new Intl.NumberFormat("en-GH", { style: "currency", currency: "GHS", maximumFractionDigits: 2 }).format(value);

function shouldAskAssistant(query: string, language: Language): boolean {
  const value = query.trim().toLocaleLowerCase();
  if (!value) return false;
  if (/[?？]/.test(value)) return true;
  const languagePatterns: Record<Language, RegExp> = {
    en: /(?:\b(?:how|what|where|when|which|who|why|can you|could you|would you|help me|recommend|suggest|compare|explain|find me|do you have|is there|are there)\b)/i,
    fr: /(?:\b(?:comment|combien|pourquoi|où|quand|quel|quelle|quels|quelles|aidez-moi|je cherche|recommandez|comparez|expliquez|avez-vous|est-ce que)\b)/i,
    tw: /(?:ɛhe|deɛn|dɛn|sɛn|mɛtumi|wobɛtumi|boa me|me pɛ sɛ|wo wɔ|wɔ he|yɛ sɛn|ɛyɛ sɛn)/i
  };
  return languagePatterns[language].test(value);
}

type AssistantMessage = { role: "user" | "assistant"; text: string };

export default function HomePage() {
  const [search, setSearch] = useState("");
  const [visualMatches, setVisualMatches] = useState<MarketplaceProduct[] | null>(null);
  const [visualSearchLoading, setVisualSearchLoading] = useState(false);
  const [voiceListening, setVoiceListening] = useState(false);
  const [voiceTranscribing, setVoiceTranscribing] = useState(false);
  const [assistantOpen, setAssistantOpen] = useState(false);
  const [assistantQuestion, setAssistantQuestion] = useState("");
  const [assistantAnswer, setAssistantAnswer] = useState("");
  const [assistantAnswerLanguage, setAssistantAnswerLanguage] = useState<Language>("en");
  const [assistantHistory, setAssistantHistory] = useState<AssistantMessage[]>([]);
  const [assistantBusy, setAssistantBusy] = useState(false);
  const [assistantSpeechBusy, setAssistantSpeechBusy] = useState(false);
  const [assistantAudioUrl, setAssistantAudioUrl] = useState("");
  const [assistantAutoSpeak, setAssistantAutoSpeak] = useState(false);
  const assistantAudioRef = useRef<HTMLAudioElement | null>(null);
  const playAssistantAudioOnReadyRef = useRef(false);
  const imageSearchInputRef = useRef<HTMLInputElement | null>(null);
  const voiceRecorderRef = useRef<MediaRecorder | null>(null);
  const voiceChunksRef = useRef<Blob[]>([]);
  const [profilePhotoUrl, setProfilePhotoUrl] = useState<string | null>(null);
  const [isAuthenticated, setIsAuthenticated] = useState(false);
  const [accountAuthLoading, setAccountAuthLoading] = useState(true);
  const [fullName, setFullName] = useState("");
  const [accountRole, setAccountRole] = useState("");
  const [sellerStatus, setSellerStatus] = useState("");
  const [hasCompanyAccount, setHasCompanyAccount] = useState(false);
  const [notificationsOpen, setNotificationsOpen] = useState(false);
  const [savedOpen, setSavedOpen] = useState(false);
  const [accountSwitcherOpen, setAccountSwitcherOpen] = useState(false);

  useEffect(() => {
    function closeDropdownsOutside(event: PointerEvent) {
      const target = event.target;
      if (!(target instanceof Element)) return;
      if (!target.closest(".notification-wrap, .mobile-notification-panel")) setNotificationsOpen(false);
      if (!target.closest(".account-switcher-wrap")) setAccountSwitcherOpen(false);
      if (!target.closest(".header-filter-wrap, .mobile-filter-panel")) setHeaderFiltersOpen(false);
      if (!target.closest(".workspace-menu-row, .workspace-menu-panel")) setMobileMenu(false);
    }
    document.addEventListener("pointerdown", closeDropdownsOutside);
    return () => document.removeEventListener("pointerdown", closeDropdownsOutside);
  }, []);
  useEffect(() => {
    let active = true;
    let requestId = 0;
    async function refreshAccountSession() {
      const currentRequest = ++requestId;
      setAccountAuthLoading(true);
      try {
        const response = await fetch("/api/auth/me", { cache: "no-store", credentials: "same-origin" });
        const data = await response.json().catch(() => ({}));
        if (!active || currentRequest !== requestId) return;
        const user = response.ok && data?.authenticated === true ? data.user : null;
        setIsAuthenticated(Boolean(user));
        setProfilePhotoUrl(user?.profilePhotoUrl || null);
        setFullName([user?.firstName || user?.legalFirstName, user?.surname || user?.lastName || user?.legalSurname].filter((part): part is string => typeof part === "string" && part.trim().length > 0).map(part => part.trim()).join(" "));
        setAccountRole(String(user?.role || "").toLowerCase());
        setSellerStatus(String(user?.sellerStatus || "").toLowerCase());
        setHasCompanyAccount(Boolean(user?.advertiserAccount));
        if (!user) setAccountSwitcherOpen(false);
      } catch {
        if (active && currentRequest === requestId) {
          setIsAuthenticated(false);
          setProfilePhotoUrl(null);
          setFullName("");
          setAccountRole("");
          setSellerStatus("");
          setHasCompanyAccount(false);
          setAccountSwitcherOpen(false);
        }
      } finally {
        if (active && currentRequest === requestId) setAccountAuthLoading(false);
      }
    }
    function onVisibilityChange() {
      if (document.visibilityState === "visible") void refreshAccountSession();
    }
    void refreshAccountSession();
    window.addEventListener("focus", refreshAccountSession);
    window.addEventListener("pageshow", refreshAccountSession);
    document.addEventListener("visibilitychange", onVisibilityChange);