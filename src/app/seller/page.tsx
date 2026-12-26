"use client";

import { FormEvent, useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { ArrowLeft, Compass, PackagePlus, ShoppingCart, Sparkles, Store, Tag } from "lucide-react";
import { prepareImageFileForUpload } from "@/lib/image-client";
import { formatGhanaMobileInput } from "@/lib/ghana-mobile";
import { MARKETPLACE_CATEGORY_NAMES, normalizeMarketplaceCategory } from "@/lib/category-taxonomy.mjs";
import VendorSubscriptionPanel from "@/components/VendorSubscriptionPanel";
import VendorListingInsights from "@/components/VendorListingInsights";

type Product = {
  _id: string;
  sellerId?: string;
  name: string;
  description?: string;
  price: number;
  discountPercent?: number;
  stock: number;
  lowStockThreshold?: number;
  status: string;
  category: string;
  images?: string[];
  image?: string;
  sizes?: string[];
  colors?: string[];
  brand?: string;
  sku?: string;
  condition?: string;
  warranty?: string;
  shippingInfo?: string;
  promotion?: { type?: string; status?: string; startsAt?: string | Date; endsAt?: string | Date; discountPrice?: number } | null;
};


/** Keep vendor stock-alert semantics identical in Home, filters and inventory rows. */
function getLowStockThreshold(product: Pick<Product, "lowStockThreshold">): number {
  const saved = Number(product.lowStockThreshold);
  return Number.isFinite(saved) && saved >= 1 ? saved : 20;
}

function isLowStock(product: Pick<Product, "stock" | "lowStockThreshold">): boolean {
  return product.stock > 0 && product.stock <= getLowStockThreshold(product);
}

function isOutOfStock(product: Pick<Product, "stock">): boolean {
  return product.stock <= 0;
}

type SellerOrderTracking = {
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

type SellerOrder = {
  _id: string;
  shipping?: {
    fullName?: string;
    phone?: string;
    addressLine1?: string;
    addressLine2?: string;
    city?: string;
    region?: string;
    country?: string;
  };
  status: string;
  createdAt: string;
  updatedAt?: string;
  currency?: string;
  items: Array<{
    name: string;
    quantity: number;
    unitPrice?: number;
    image?: string;
  }>;
  sellerDeliveryTracking?: Record<string, SellerOrderTracking>;
  deliveryHistory?: Array<{
    event?: string;
    status?: string;
    note?: string;
    createdAt?: string;
  }>;
};

type SellerOrderPagination = {
  page: number;
  pageSize: number;
  totalItems: number;
  totalPages: number;
  hasPreviousPage: boolean;
  hasNextPage: boolean;
};

type IdentityDocumentType = "ghana-card-front" | "ghana-card-back" | "passport-photo";

type SellerProfile = {
  legalFirstName: string;
  legalSurname: string;
  dateOfBirth: string;
  ghanaCardNumber: string;
  identityVerificationStatus: string;
  phone: string;
  ghanaPostGpsAddress: string;
  shopLocation: string;
  townCity: string;
  storeName: string;
  description: string;
  country: string;
  region: string;
  businessCertificateNumber: string;
  businessDocumentKeys: string[];
  businessType: "retail" | "wholesale" | "suppliers" | "manufacturers";
  consent: boolean;
};

type ProductForm = {
  name: string;
  description: string;
  category: string;
  region: string;
  town: string;
  price: string;
  discountPercent: string;
  promotionType: string;
  promotionStartsAt: string;
  promotionEndsAt: string;
  stock: string;
  images: string[];
  sizes: string;
  colors: string;
  brand: string;
  sku: string;
  condition: string;
  warranty: string;
  shippingInfo: string;
};

type PromotionEdit = { type: string; startsAt: string; endsAt: string; discountPercent: string };
type ProductDetailsEdit = { name: string; description: string; price: string; images: string };

function toLocalDateTime(value: string | Date | undefined) {
  if (!value) return "";
  const date = new Date(value instanceof Date ? value.getTime() : value);
  if (!Number.isFinite(date.getTime())) return "";
  const local = new Date(date.getTime() - date.getTimezoneOffset() * 60000);
  return local.toISOString().slice(0, 16);
}

const initialProduct: ProductForm = {
  name: "",
  description: "",
  category: "",
  region: "",
  town: "",
  price: "",
  discountPercent: "",
  promotionType: "none",
  promotionStartsAt: "",
  promotionEndsAt: "",
  stock: "",
  images: [""],
  sizes: "",
  colors: "",
  brand: "",
  sku: "",
  condition: "New",
  warranty: "",
  shippingInfo: "",
};

export default function SellerPage() {
  const [products, setProducts] = useState<Product[]>([]);
  const [inventoryEdits, setInventoryEdits] = useState<Record<string, { stock: string; threshold: string }>>({});
  const [inventoryBusyId, setInventoryBusyId] = useState<string | null>(null);
  const [promotionEdits, setPromotionEdits] = useState<Record<string, PromotionEdit>>({});
  const [promotionBusyId, setPromotionBusyId] = useState<string | null>(null);
  const [productDetailsEdits, setProductDetailsEdits] = useState<Record<string, ProductDetailsEdit>>({});
  const [productDetailsEditId, setProductDetailsEditId] = useState<string | null>(null);
  const [productDetailsBusyId, setProductDetailsBusyId] = useState<string | null>(null);
  const [productStatusBusyId, setProductStatusBusyId] = useState<string | null>(null);
  const [productArchiveBusyId, setProductArchiveBusyId] = useState<string | null>(null);
  const [sellerOrders, setSellerOrders] = useState<SellerOrder[]>([]);
  const [trackingDrafts, setTrackingDrafts] = useState<Record<string, { status: string; senderName: string; senderPhone: string; vehicle: string; deliveryTime: string; from: string; to: string; note: string }>>({});
  const [trackingBusyId, setTrackingBusyId] = useState<string | null>(null);
  const [sellerOrdersPage, setSellerOrdersPage] = useState(1);
  const [sellerOrdersPagination, setSellerOrdersPagination] = useState<SellerOrderPagination | null>(null);
  const [sellerOrdersLoading, setSellerOrdersLoading] = useState(false);
  const [sellerOrdersMessage, setSellerOrdersMessage] = useState("");
  const [sellerStatus, setSellerStatus] = useState("loading");
  const [identityDocuments, setIdentityDocuments] = useState({ ghanaCardFront: false, ghanaCardBack: false, passportPhoto: false });
  const [identityAiConsent, setIdentityAiConsent] = useState(false);
  const [profile, setProfile] = useState<SellerProfile>({
    legalFirstName: "",
    legalSurname: "",
    dateOfBirth: "",
    ghanaCardNumber: "",
    identityVerificationStatus: "not_started",
    phone: "",
    ghanaPostGpsAddress: "",
    shopLocation: "",
    townCity: "",
    storeName: "",
    description: "",
    country: "Ghana",
    region: "",
    businessCertificateNumber: "",
    businessDocumentKeys: [],
    businessType: "retail",
    consent: false,
  });
  const [product, setProduct] = useState<ProductForm>({ ...initialProduct });
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);
  const [showManualListing, setShowManualListing] = useState(false);
  const [aiNotes, setAiNotes] = useState("");
  const [aiBusy, setAiBusy] = useState(false);
  const [aiMessage, setAiMessage] = useState("");
  const [aiDraftApplied, setAiDraftApplied] = useState(false);
  const [activeWorkspaceSection, setActiveWorkspaceSection] = useState<"home" | "listings" | "enquiries" | "promote" | "insights" | "shop">("home");
  const [inventorySearch, setInventorySearch] = useState("");
  const [inventoryFilter, setInventoryFilter] = useState<"all" | "active" | "low" | "paused" | "archived">("all");
  const [boostOpenId, setBoostOpenId] = useState<string | null>(null);
  const [boostBusyId, setBoostBusyId] = useState<string | null>(null);
  const [boostNotes, setBoostNotes] = useState<Record<string, string>>({});
  const [uploadingPhoto, setUploadingPhoto] = useState<number | null>(null);
  const [certificateBusy, setCertificateBusy] = useState(false);
  const [businessDocumentBusy, setBusinessDocumentBusy] = useState(false);

  const loadSellerOrders = useCallback(async (page = 1) => {
    setSellerOrdersLoading(true);
    setSellerOrdersMessage("");
    try {
      const response = await fetch(`/api/seller/orders?page=${page}&pageSize=10`, {
        cache: "no-store",
      });
      const data = await response.json().catch(() => ({}));
      if (!response.ok) {
        setSellerOrders([]);
        setSellerOrdersPagination(null);
        setSellerOrdersMessage(data.error || "Unable to load your orders.");
        return;
      }
      setSellerOrders(Array.isArray(data.items) ? data.items : []);
      setSellerOrdersPagination(data.pagination || null);
      setSellerOrdersPage(page);
    } catch {
      setSellerOrdersMessage("Your orders could not be loaded. Check your connection and try again.");
    } finally {
      setSellerOrdersLoading(false);
    }
  }, []);

  function getTrackingDraft(order: SellerOrder) {
    return trackingDrafts[order._id] || { status: "pending_delivery", senderName: "", senderPhone: "", vehicle: "", deliveryTime: "", from: "", to: "", note: "" };
  }

  async function saveDeliveryTracking(order: SellerOrder) {
    const draft = getTrackingDraft(order);
    setTrackingBusyId(order._id);
    setMessage("");
    try {
      const response = await fetch(`/api/orders/${encodeURIComponent(order._id)}/tracking`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(draft),
      });
      const data = await response.json().catch(() => ({}));
      if (!response.ok) {
        setMessage(data.error || "Unable to update delivery tracking.");
        return;
      }
      setMessage("Delivery tracking updated and the buyer has been notified.");
      await loadSellerOrders(sellerOrdersPage);
    } catch {
      setMessage("Unable to update delivery tracking. Please try again.");
    } finally {
      setTrackingBusyId(null);
    }
  }

  const load = useCallback(async () => {
    try {
      const statusResponse = await fetch("/api/seller/onboard", { cache: "no-store" });
      const statusData = await statusResponse.json().catch(() => ({}));
      if (!statusResponse.ok) {
        setSellerStatus("not_applied");
        setMessage(statusData.error || "Unable to check your vendor application status.");
        return;
      }
      const currentStatus = statusData.status || "not_applied";
      setSellerStatus(currentStatus);
      setProfile((current) => ({
        ...current,
        legalFirstName: statusData.legalFirstName || current.legalFirstName,
        legalSurname: statusData.legalSurname || current.legalSurname,
        dateOfBirth: statusData.dateOfBirth || current.dateOfBirth,
        ghanaCardNumber: statusData.ghanaCardNumber || current.ghanaCardNumber,
        identityVerificationStatus: statusData.identityVerificationStatus || current.identityVerificationStatus,
        phone: statusData.phone || current.phone,
        ghanaPostGpsAddress: statusData.ghanaPostGpsAddress || current.ghanaPostGpsAddress,
        shopLocation: statusData.shopLocation || current.shopLocation,
        townCity: statusData.townCity || current.townCity,
        storeName: statusData.storeName || current.storeName,
        description: statusData.description || current.description,
        country: statusData.country || current.country,
        region: statusData.region || current.region,
        businessCertificateNumber: statusData.businessCertificateNumber || current.businessCertificateNumber,
        businessType: statusData.businessType || current.businessType,
      }));
      setIdentityDocuments({
        ghanaCardFront: statusData.identityDocuments?.ghanaCardFront === true,
        ghanaCardBack: statusData.identityDocuments?.ghanaCardBack === true,
        passportPhoto: statusData.identityDocuments?.passportPhoto === true,
      });
      if (currentStatus !== "approved") {
        setProducts([]);
        return;
      }

      await loadSellerOrders(1);
      const response = await fetch("/api/seller/products", { cache: "no-store" });
      const data = await response.json().catch(() => ({}));
      if (response.ok) setProducts(Array.isArray(data.items) ? data.items : []);
      else setMessage(data.error || "Unable to load your approved vendor inventory.");
    } catch {
      setSellerStatus("error");
      setMessage("Unable to verify your vendor application status. Check your connection and try again.");
    }
  }, [loadSellerOrders]);

  const recommendedPromotion = (() => {
    const price = Number(product.price);
    const stock = Number(product.stock);
    if (!product.name.trim() || !product.category) return "new_arrivals";
    if (Number.isFinite(price) && price >= 500 && Number.isFinite(stock) && stock > 0) return "percentage_off_sale";
    if (Number.isFinite(stock) && stock >= 20) return "flash_sale";
    return "limited_time_discount";
  })();
  const promotionLabels: Record<string, string> = {
    new_arrivals: "New Arrivals",
    flash_sale: "Flash Sale",
    percentage_off_sale: "Percentage-Off Sale",
    limited_time_discount: "Limited-Time Discount",
    black_friday: "Black Friday",
    akwaaba_promo: "Akwaaba Promo",
    christmas: "Christmas Offers",
    eid: "Happy Eid",
    ramadan: "Ramadan Offers",
    akwasidae: "Akwasidae Promo",
    bronya_akyedɛ: "Bronya Akyedeɛ Promo",
    otekokooso: "Otekokooso Promo",
    opemsuo: "Opemsuo Promo",
    lucky_day_sales: "Lucky Day Sales",
  };

  const lowStockProducts = products.filter(isLowStock);
  const outOfStockProducts = products.filter(isOutOfStock);
  const inventoryTabs: Array<{ id: "all" | "active" | "low" | "paused" | "archived"; label: string; count: number }> = [
    { id: "all", label: "All", count: products.length },
    { id: "active", label: "Live", count: products.filter((item) => item.status === "active").length },
    { id: "low", label: "Low or out of stock", count: products.filter((item) => item.status !== "archived" && (isLowStock(item) || isOutOfStock(item))).length },
    { id: "paused", label: "Paused", count: products.filter((item) => item.status === "paused").length },
    { id: "archived", label: "Archived", count: products.filter((item) => item.status === "archived").length },
  ];
  const inventoryQuery = inventorySearch.trim().toLowerCase();
  const visibleInventory = products.filter((item) => {
    if (inventoryQuery && !`${item.name} ${item.category}`.toLowerCase().includes(inventoryQuery)) return false;
    if (inventoryFilter === "active") return item.status === "active";
    if (inventoryFilter === "paused") return item.status === "paused";
    if (inventoryFilter === "archived") return item.status === "archived";
    if (inventoryFilter === "low") return item.status !== "archived" && (isLowStock(item) || isOutOfStock(item));
    return true;
  });
  const activeProducts = products.filter((item) => item.status === "active");
  const currentPageOrderCounts = sellerOrders.reduce<Record<string, number>>((counts, order) => {
    counts[order.status] = (counts[order.status] || 0) + 1;
    return counts;
  }, {});

  // Load the authenticated seller workspace once on mount.
  useEffect(() => {
    void load();
  }, [load]);

  useEffect(() => {
    if (sellerStatus !== "approved") return;
    const target = document.getElementById(`vendor-section-${activeWorkspaceSection}`);
    target?.scrollIntoView({ behavior: "smooth", block: "start" });
  }, [activeWorkspaceSection, sellerStatus]);

  // Keep seller onboarding in the dedicated guided flow. Approved and pending
  // sellers remain in this workspace; unsubmitted or rejected applications use
  // the same five-step registration experience regardless of entry point.
  useEffect(() => {
    if (["not_applied", "not_seller", "rejected"].includes(sellerStatus)) {
      window.location.replace("/seller/onboarding");
    }
  }, [sellerStatus]);

  async function uploadPhoto(index: number, file?: File) {
    if (!file) return;
    if (file.size <= 0 || file.size > 15 * 1024 * 1024) {
      setMessage("Choose an image smaller than 15 MB.");
      return;
    }

    setUploadingPhoto(index);
    setMessage("");

    async function sendImage(source: File) {
      const body = new FormData();
      body.append("file", source);
      const response = await fetch("/api/uploads", { method: "POST", body });
      const data = await response.json().catch(() => ({}));
      return { response, data };
    }

    try {
      let result = await sendImage(file);
      if (!result.response.ok && result.response.status === 415) {
        const convertedFile = await prepareImageFileForUpload(file, "product");
        result = await sendImage(convertedFile);
      }
      if (!result.response.ok) {
        setMessage(result.data.error || "Image upload failed.");
        return;
      }

      setProduct((current) => ({
        ...current,
        images: current.images.map((url, imageIndex) =>
          imageIndex === index ? String(result.data.url || url) : url,
        ),
      }));
      setMessage("Photo converted and optimized for Kejetia Online Mall.");
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "Image upload service is unavailable. Please try again.");
    } finally {
      setUploadingPhoto(null);
    }
  }

  async function onboard(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!identityDocuments.ghanaCardFront || !identityDocuments.ghanaCardBack || !identityDocuments.passportPhoto) {
      setMessage("Upload the front and back of your Ghana Card and your passport-size photo before submitting.");
      return;
    }
    setBusy(true);
    setMessage("");

    try {
      const response = await fetch("/api/seller/onboard", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(profile),
      });
      const data = await response.json().catch(() => ({}));
      if (response.ok) setSellerStatus(data.status || "pending");
      setMessage(data.message || data.error || "Application submitted.");

      if (!response.ok) {
        setMessage(data.error || "Unable to submit vendor application.");
        return;
      }
      setMessage(data.message || "Vendor application submitted for review.");
      await load();
    } catch {
      setMessage("Unable to submit vendor application. Please try again.");
    } finally {
      setBusy(false);
    }
  }

  async function uploadIdentityDocument(documentType: IdentityDocumentType, file?: File) {
    if (!file) return;
    if (file.size <= 0 || file.size > 15 * 1024 * 1024) {
      setMessage("Choose an identity image smaller than 15 MB.");
      return;
    }
    if (documentType === "ghana-card-front") {
      if (!identityAiConsent) {
        setMessage("Consent to the Ghana Card text check before uploading the card front.");
        return;
      }
      if (!/^GHA-[0-9]{9}-[0-9]$/.test(profile.ghanaCardNumber.trim().toUpperCase())) {
        setMessage("Enter a valid Ghana Card number before uploading the card front.");
        return;
      }
    }
    setMessage("Uploading identity document securely…");
    const createBody = (source: File) => {
      const body = new FormData();
      body.append("file", source);
      body.append("documentType", documentType);
      if (documentType === "ghana-card-front") {
        body.append("applicantFirstName", profile.legalFirstName.trim());
        body.append("applicantSurname", profile.legalSurname.trim());
        body.append("applicantDateOfBirth", profile.dateOfBirth);
        body.append("identityAiConsent", String(identityAiConsent));
        body.append("ghanaCardNumber", profile.ghanaCardNumber.trim().toUpperCase());
      }
      return body;
    };
    try {
      let response = await fetch("/api/seller/business-documents", { method: "POST", body: createBody(file) });
      let data = await response.json().catch(() => ({}));
      if (!response.ok && response.status === 415) {
        const convertedFile = await prepareImageFileForUpload(file, "document");
        response = await fetch("/api/seller/business-documents", { method: "POST", body: createBody(convertedFile) });
        data = await response.json().catch(() => ({}));
      }
      if (!response.ok) throw new Error(data.error || "Identity document upload failed.");
      setIdentityDocuments((current) => ({
        ...current,
        ...(documentType === "ghana-card-front" ? { ghanaCardFront: true } : {}),
        ...(documentType === "ghana-card-back" ? { ghanaCardBack: true } : {}),
        ...(documentType === "passport-photo" ? { passportPhoto: true } : {}),
      }));
      if (documentType === "ghana-card-front") {
        setProfile((current) => ({ ...current, identityVerificationStatus: "pending_review" }));
        setMessage("Ghana Card details matched your entered name and date of birth. Your identity verification request is pending review; this is not an authenticity check.");
      } else {
        setMessage("Identity document uploaded securely.");
      }
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "Identity document upload failed.");
    }
  }

  async function uploadBusinessDocuments(files: File[]) {
    if (!files.length) return;
    setBusinessDocumentBusy(true); setMessage("");
    try {
      const keys: string[] = [];
      for (const file of files) {
        async function sendDocument(source: File) {
          const body = new FormData();
          body.append("file", source);
          const response = await fetch("/api/seller/business-documents", { method: "POST", body });
          const data = await response.json().catch(() => ({}));
          return { response, data };
        }

        let result = await sendDocument(file);
        const isPdf = file.type === "application/pdf" || file.name.toLowerCase().endsWith(".pdf");
        if (!result.response.ok && result.response.status === 415 && !isPdf) {
          const convertedFile = await prepareImageFileForUpload(file, "document");
          result = await sendDocument(convertedFile);
        }
        if (!result.response.ok) throw new Error(result.data.error || ("Could not upload " + file.name + "."));
        keys.push(String(result.data.key));
      }
      setProfile((current) => ({ ...current, businessDocumentKeys: [...current.businessDocumentKeys, ...keys] }));
      setMessage(keys.length + " optional business document(s) uploaded. Photo images were optimized automatically; PDFs remain unchanged.");
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "Unable to upload business documents.");
    } finally {
      setBusinessDocumentBusy(false);
    }
  }

  async function updateBusinessCertificate(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setCertificateBusy(true);
    setMessage("");
    try {
      const response = await fetch("/api/seller/onboard", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ businessCertificateNumber: profile.businessCertificateNumber }),
      });
      const data = await response.json().catch(() => ({}));
      setMessage(data.message || data.error || "Business certificate update submitted.");
    } catch {
      setMessage("Unable to update your business certificate. Please try again.");
    } finally {
      setCertificateBusy(false);
    }
  }

  async function saveInventory(item: Product) {
    const edit = inventoryEdits[item._id] || {
      stock: String(item.stock),
      threshold: String(getLowStockThreshold(item)),
    };
    if (edit.stock.trim() === "" || edit.threshold.trim() === "") {
      setMessage("Enter both stock quantity and low-stock alert threshold.");
      return;
    }

    const stock = Number(edit.stock);
    const lowStockThreshold = Number(edit.threshold);
    if (!Number.isSafeInteger(stock) || stock < 0 || !Number.isSafeInteger(lowStockThreshold) || lowStockThreshold < 1) {
      setMessage("Enter a whole-number stock quantity (0 or more) and a low-stock alert threshold (at least 1).");
      return;
    }

    setInventoryBusyId(item._id);
    setMessage("");
    try {
      const response = await fetch(`/api/seller/products/${encodeURIComponent(item._id)}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ stock, lowStockThreshold }),
      });
      const data = await response.json().catch(() => ({}));
      if (!response.ok) {
        setMessage(data.error || "Unable to update inventory.");
        return;
      }
      setProducts((current) => current.map((productItem) =>
        productItem._id === item._id ? { ...productItem, stock, lowStockThreshold } : productItem,
      ));
      setMessage("Inventory updated.");
    } catch {
      setMessage("Unable to update inventory. Please try again.");
    } finally {
      setInventoryBusyId(null);
    }
  }

  /** Kejetia AI Assist drafts the title, description and category; the vendor reviews everything before saving. */
  async function runListingAssist() {
    const notes = aiNotes.trim();
    if (notes.length < 3) { setAiMessage("Tell Kejetia AI Assist what you are selling first."); return; }
    setAiBusy(true);
    setAiMessage("");
    try {
      const response = await fetch("/api/seller/products/ai-assist", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ notes }),
      });
      const data = await response.json().catch(() => ({}));
      if (!response.ok || !data.draft) {
        setAiMessage(data.error || "Kejetia AI Assist is not available right now. You can fill the form in yourself.");
        return;
      }
      setProduct((current) => ({ ...current, name: data.draft.name, description: data.draft.description, category: data.draft.category || current.category }));
      setAiDraftApplied(true);
      setShowManualListing(true);
      setAiMessage("");
    } catch {
      setAiMessage("Kejetia AI Assist is not available right now. You can fill the form in yourself.");
    } finally {
      setAiBusy(false);
    }
  }

  /** Quick stock change from the inventory row: one unit up or down, saved straight away. */
  async function adjustStock(item: Product, change: 1 | -1) {
    const stock = item.stock + change;
    if (stock < 0) return;
    setInventoryBusyId(item._id);
    setMessage("");
    try {
      const response = await fetch(`/api/seller/products/${encodeURIComponent(item._id)}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ stock }),
      });
      const data = await response.json().catch(() => ({}));
      if (!response.ok) {
        setMessage(data.error || "Unable to update stock.");
        return;
      }
      setProducts((current) => current.map((productItem) => productItem._id === item._id ? { ...productItem, stock } : productItem));
      setInventoryEdits((current) => {
        const next = { ...current };
        delete next[item._id];
        return next;
      });
    } catch {
      setMessage("Unable to update stock. Please try again.");
    } finally {
      setInventoryBusyId(null);
    }
  }

  /** One-tap Boost: sends this listing for review as a Sponsored product. Nothing is charged here. */
  async function boostListing(item: Product, days: 7 | 30) {
    setBoostBusyId(item._id);
    setBoostNotes((current) => ({ ...current, [item._id]: "" }));
    try {
      const response = await fetch(`/api/seller/products/${encodeURIComponent(item._id)}/boost`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ days }),
      });
      const data = await response.json().catch(() => ({}));
      setBoostNotes((current) => ({ ...current, [item._id]: response.ok ? (data.message || "Boost sent for review. Nothing has been charged.") : (data.error || "The boost was not sent. Please try again.") }));
    } catch {
      setBoostNotes((current) => ({ ...current, [item._id]: "The boost was not sent. Check your connection and try again." }));
    } finally {
      setBoostBusyId(null);
    }
  }

  /** Move one photo to the front so it becomes the cover shoppers see first. Saved with "Save details". */
  function makeCoverPhoto(itemId: string, index: number) {
    setProductDetailsEdits((current) => {
      const draft = current[itemId];
      if (!draft) return current;
      const urls = draft.images.split(/\r?\n/).map((url) => url.trim()).filter(Boolean);
      if (index <= 0 || index >= urls.length) return current;
      const [cover] = urls.splice(index, 1);
      return { ...current, [itemId]: { ...draft, images: [cover, ...urls].join("\n") } };
    });
  }

  function beginProductDetailsEdit(item: Product) {
    setProductDetailsEditId(item._id);
    setProductDetailsEdits((current) => ({
      ...current,
      [item._id]: {
        name: item.name || "",
        description: item.description || "",
        price: String(item.price ?? ""),
        images: (Array.isArray(item.images) && item.images.length ? item.images : item.image ? [item.image] : []).join("\n"),
      },
    }));
    setMessage("");
  }

  async function saveProductDetails(item: Product) {
    const draft = productDetailsEdits[item._id];
    if (!draft) return;
    const name = draft.name.trim();
    const description = draft.description.trim();
    const price = Number(draft.price);
    const images = draft.images.split(/\r?\n/).map((url) => url.trim()).filter(Boolean);
    if (!name || name.length > 160 || !description || description.length > 4000) {
      setMessage("Enter a product name (up to 160 characters) and description (up to 4,000 characters).");
      return;
    }
    if (!Number.isFinite(price) || price <= 0) {
      setMessage("Enter a positive product price in Ghanaian cedis.");
      return;
    }
    if (images.length > 5 || images.some((url) => !/^https?:\/\//i.test(url))) {
      setMessage("Use up to five valid image URLs or upload replacement photos.");
      return;
    }

    setProductDetailsBusyId(item._id);
    setMessage("");
    try {
      const response = await fetch(`/api/seller/products/${encodeURIComponent(item._id)}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name, description, price, images }),
      });
      const data = await response.json().catch(() => ({}));
      if (!response.ok) {
        setMessage(data.error || "Unable to update product details.");
        return;
      }
      setProducts((current) => current.map((productItem) =>
        productItem._id === item._id
          ? { ...productItem, name, description, price: Math.round(price * 100) / 100, images, image: images[0] || "" }
          : productItem
      ));
      setProductDetailsEditId(null);
      setMessage(data.message || "Product details updated.");
    } catch {
      setMessage("Unable to update product details. Please try again.");
    } finally {
      setProductDetailsBusyId(null);
    }
  }

  async function uploadExistingProductPhoto(item: Product, index: number, file?: File) {
    if (!file) return;
    if (file.size <= 0 || file.size > 15 * 1024 * 1024) {
      setMessage("Choose an image smaller than 15 MB.");
      return;
    }
    setUploadingPhoto(index);
    setMessage("");
    try {
      async function sendImage(source: File) {
        const body = new FormData();
        body.append("file", source);
        const response = await fetch("/api/uploads", { method: "POST", body });
        const data = await response.json().catch(() => ({}));
        return { response, data };
      }
      let result = await sendImage(file);
      if (!result.response.ok && result.response.status === 415) {
        result = await sendImage(await prepareImageFileForUpload(file, "product"));
      }
      if (!result.response.ok || typeof result.data.url !== "string") {
        setMessage(result.data.error || "Image upload failed.");
        return;
      }
      setProductDetailsEdits((current) => {
        const draft = current[item._id] || {
          name: item.name || "",
          description: item.description || "",
          price: String(item.price ?? ""),
          images: (Array.isArray(item.images) && item.images.length ? item.images : item.image ? [item.image] : []).join("\n"),
        };
        const images = draft.images.split(/\r?\n/).map((url) => url.trim());
        while (images.length <= index) images.push("");
        images[index] = result.data.url;
        return { ...current, [item._id]: { ...draft, images: images.join("\n") } };
      });
      setMessage("Replacement photo uploaded and optimized.");
    } catch {
      setMessage("Image upload service is unavailable. Please try again.");
    } finally {
      setUploadingPhoto(null);
    }
  }

  async function changeProductStatus(item: Product, status: "active" | "paused") {
    setProductStatusBusyId(item._id);
    setMessage("");
    try {
      const response = await fetch(`/api/seller/products/${encodeURIComponent(item._id)}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ status }),
      });
      const data = await response.json().catch(() => ({}));
      if (!response.ok) {
        setMessage(data.error || "Unable to change product visibility.");
        return;
      }
      setProducts((current) => current.map((productItem) => productItem._id === item._id ? { ...productItem, status } : productItem));
      setMessage(data.message || "Product visibility updated.");
    } catch {
      setMessage("Unable to change product visibility. Please try again.");
    } finally {
      setProductStatusBusyId(null);
    }
  }

  async function archiveProduct(item: Product) {
    if (!window.confirm(`Archive “${item.name}”? It will disappear from the marketplace, while existing order history remains available.`)) return;
    setProductArchiveBusyId(item._id);
    setMessage("");
    try {
      const response = await fetch(`/api/seller/products/${encodeURIComponent(item._id)}`, { method: "DELETE" });
      const data = await response.json().catch(() => ({}));
      if (!response.ok) {
        setMessage(data.error || "Unable to archive product.");
        return;
      }
      setProducts((current) => current.map((productItem) => productItem._id === item._id ? { ...productItem, status: "archived" } : productItem));
      if (productDetailsEditId === item._id) setProductDetailsEditId(null);
      setMessage(data.message || "Product archived.");
    } catch {
      setMessage("Unable to archive product. Please try again.");
    } finally {
      setProductArchiveBusyId(null);
    }
  }

  function getPromotionEdit(item: Product): PromotionEdit {
    const existing = promotionEdits[item._id];
    if (existing) return existing;
    const promotion = item.promotion;
    const isDiscount = ["flash_sale", "limited_time_discount", "percentage_off_sale"].includes(promotion?.type || "");
    const percent = isDiscount && Number(item.price) > 0 && Number(promotion?.discountPrice) > 0
      ? String(Math.round((1 - Number(promotion?.discountPrice) / Number(item.price)) * 10000) / 100)
      : "";
    return {
      type: promotion?.status === "active" ? promotion.type || "none" : "none",
      startsAt: toLocalDateTime(promotion?.startsAt),
      endsAt: toLocalDateTime(promotion?.endsAt),
      discountPercent: percent,
    };
  }

  async function savePromotion(item: Product) {
    const edit = getPromotionEdit(item);
    const isDiscount = ["flash_sale", "limited_time_discount", "percentage_off_sale"].includes(edit.type);
    if (edit.type !== "none" && edit.type !== "new_arrivals") {
      if (!edit.startsAt || !edit.endsAt) {
        setMessage("Enter both a promotion start date and end date.");
        return;
      }
      const startsAt = new Date(edit.startsAt);
      const endsAt = new Date(edit.endsAt);
      if (!Number.isFinite(startsAt.getTime()) || !Number.isFinite(endsAt.getTime()) ||
          endsAt <= new Date() || endsAt <= startsAt || endsAt.getTime() - startsAt.getTime() > 14 * 24 * 60 * 60 * 1000) {
        setMessage("Enter valid promotion dates. The end must be in the future, after the start, and within 14 days.");
        return;
      }
    }
    const discountPercent = Number(edit.discountPercent || 0);
    if (isDiscount && (!Number.isFinite(discountPercent) || discountPercent <= 0 || discountPercent >= 100)) {
      setMessage("Enter a discount greater than 0% and less than 100%.");
      return;
    }
    setPromotionBusyId(item._id);
    setMessage("");
    try {
      const promotion = edit.type === "none" ? null : {
        type: edit.type,
        ...(edit.type === "new_arrivals" ? {} : {
          startsAt: new Date(edit.startsAt).toISOString(),
          endsAt: new Date(edit.endsAt).toISOString(),
        }),
      };
      const response = await fetch(`/api/seller/products/${encodeURIComponent(item._id)}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ promotion, discountPercent: isDiscount ? discountPercent : 0 }),
      });
      const data = await response.json().catch(() => ({}));
      if (!response.ok) {
        setMessage(data.error || "Unable to update promotion.");
        return;
      }
      await load();
      setPromotionEdits((current) => {
        const next = { ...current };
        delete next[item._id];
        return next;
      });
      setMessage(edit.type === "none" ? "Promotion removed." : "Promotion updated.");
    } catch {
      setMessage("Unable to update promotion. Please try again.");
    } finally {
      setPromotionBusyId(null);
    }
  }

  async function endPromotion(item: Product) {
    setPromotionBusyId(item._id);
    setMessage("");
    try {
      const response = await fetch(`/api/seller/products/${encodeURIComponent(item._id)}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ endPromotion: true }),
      });
      const data = await response.json().catch(() => ({}));
      if (!response.ok) {
        setMessage(data.error || "Unable to end promotion.");
        return;
      }
      setPromotionEdits((current) => {
        const next = { ...current };
        delete next[item._id];
        return next;
      });
      await load();
      setMessage("Promotion ended.");
    } catch {
      setMessage("Unable to end promotion. Please try again.");
    } finally {
      setPromotionBusyId(null);
    }
  }

  async function addProduct(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setMessage("");

    const discountPromotion = ["flash_sale", "limited_time_discount", "percentage_off_sale"].includes(product.promotionType);
    const price = Number(product.price);
    const discountPercent = Number(product.discountPercent);
    if (product.promotionType !== "none" && product.promotionType !== "new_arrivals") {
      if (!product.promotionStartsAt || !product.promotionEndsAt) {
        setMessage("Enter both a promotion start date and end date.");
        return;
      }
      const startsAt = new Date(product.promotionStartsAt);
      const endsAt = new Date(product.promotionEndsAt);
      const now = new Date();
      if (!Number.isFinite(startsAt.getTime()) || !Number.isFinite(endsAt.getTime())) {
        setMessage("Enter valid promotion start and end dates.");
        return;
      }
      if (endsAt <= now) {
        setMessage("The promotion end date must be in the future.");
        return;
      }
      if (endsAt <= startsAt) {
        setMessage("The promotion end date must be later than its start date.");
        return;
      }
      if (endsAt.getTime() - startsAt.getTime() > 14 * 24 * 60 * 60 * 1000) {
        setMessage("Promotions cannot last longer than 14 days.");
        return;
      }
    }
    if (discountPromotion) {
      if (!Number.isFinite(discountPercent) || discountPercent <= 0 || discountPercent >= 100) {
        setMessage("Enter a discount greater than 0% and less than 100%.");
        return;
      }
      const discountedPrice = Math.round(Math.round(price * 100) / 100 * (1 - Math.round(discountPercent * 100) / 10000) * 100) / 100;
      if (!Number.isFinite(price) || price <= 0 || discountedPrice <= 0 || discountedPrice >= Math.round(price * 100) / 100) {
        setMessage("This discount would not produce a valid lower price. Check the product price and discount percentage.");
        return;
      }
    }

    setBusy(true);
    const payload = {
      ...product,
      price,
      discountPercent: Number(product.discountPercent || 0),
      promotion: product.promotionType === "none" ? null : { type: product.promotionType, ...(product.promotionType === "new_arrivals" ? {} : { startsAt: new Date(product.promotionStartsAt).toISOString(), endsAt: new Date(product.promotionEndsAt).toISOString() }) },
      stock: Number(product.stock),
      images: product.images
        .map((image) => image.trim())
        .filter(Boolean)
        .slice(0, 5),
      sizes: product.sizes
        .split(",")
        .map((size) => size.trim())
        .filter(Boolean),
      colors: product.colors
        .split(",")
        .map((color) => color.trim())
        .filter(Boolean),
      brand: product.brand,
      sku: product.sku,
      condition: product.condition,
      warranty: product.warranty,
      shippingInfo: product.shippingInfo,
    };

    try {
      const response = await fetch("/api/seller/products", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const data = await response.json().catch(() => ({}));

      if (!response.ok) {
        setMessage(data.error || "Unable to add product.");
        return;
      }

      setProduct({ ...initialProduct, images: ["" ] });
      setMessage("Product added.");
      await load();
    } catch {
      setMessage("Unable to add product. Please try again.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <main className="app-page">
      <div className="app-shell">
        <Link href="/" className="back-link">
          <ArrowLeft size={16} /> Kejetia Online Mall
        </Link>

        <div className="page-title">
          <div>
            <span className="section-kicker">VENDOR CENTRE</span>
            <h1>Build your shop.</h1>
            <p>
              {sellerStatus === "approved" ? "Manage your shop, orders and inventory from one place." : "Track your vendor application and manage your shop setup."}
            </p>
          </div>
          <Link href="/account" className="button button-soft">
            Account
          </Link>
          {sellerStatus === "approved" && (
            <>
              <Link href="/seller/payouts" className="button button-soft">
                Customer payments
              </Link>
              <Link href="/seller/analytics" className="button button-soft">
                Sales analytics
              </Link>
              <Link href="/seller/direct-deals" className="button button-soft">Direct deals</Link>
              <Link href="/advertise" className="button button-soft">Ads &amp; promotions</Link>
              {products[0]?.sellerId && /^[a-f\d]{24}$/i.test(products[0].sellerId) && <Link href={`/profile/${products[0].sellerId}`} className="button button-soft">View public profile</Link>}
            </>
          )}
        </div>

        {sellerStatus === "approved" && (
          <nav className="vendor-centre-nav" aria-label="Vendor Centre sections">
            {([
              ["home", "Home"],
              ["listings", "Listings"],
              ["enquiries", "Enquiries"],
              ["promote", "Promote"],
              ["insights", "Insights"],
              ["shop", "My Shop"],
            ] as const).map(([section, label]) => (
              <button
                key={section}
                type="button"
                className={activeWorkspaceSection === section ? "is-active" : ""}
                aria-current={activeWorkspaceSection === section ? "page" : undefined}
                onClick={() => setActiveWorkspaceSection(section)}
              >
                {label}
              </button>
            ))}
          </nav>
        )}

        {sellerStatus === "approved" && activeWorkspaceSection === "home" && <VendorSubscriptionPanel />}

        {sellerStatus === "pending" && (
          <section className="seller-review-panel">
            <div className="seller-review-icon"><Store size={26} /></div>
            <div className="seller-review-content">
              <span className="seller-status-label">APPLICATION RECEIVED</span>
              <h2>Your shop is being reviewed</h2>
              <p>Your vendor application has been received. Our team will review the submitted details and identity documents before enabling product listings.</p>
              <div className="seller-review-steps">
                <span className="seller-review-step is-complete">Registration completed</span>
                <span className="seller-review-step is-current">Verification in progress</span>
                <span className="seller-review-step">Vendor access after approval</span>
              </div>
              <div className="seller-review-actions">
                <Link href="/" className="button button-primary">Continue shopping</Link>
                <Link href="/account" className="button button-soft">Account settings</Link>
              </div>
            </div>
          </section>
        )}

        {sellerStatus === "loading" && (
          <section className="dashboard-card"><div className="loading-card" role="status">Loading your Vendor Centre…</div></section>
        )}

        {["not_applied", "not_seller", "rejected"].includes(sellerStatus) && (
          <section className="dashboard-card">
            <div className="card-heading">
              <Store />
              <div>
                <h2>{sellerStatus === "pending" || sellerStatus === "loading" || sellerStatus === "error" ? "Vendor application status" : sellerStatus === "rejected" ? "Vendor application" : "Apply to become a vendor"}</h2>
                <p>{sellerStatus === "pending" ? "Your application is under review. Product listing will unlock after approval." : sellerStatus === "loading" ? "Checking your vendor approval…" : sellerStatus === "error" ? "We could not retrieve your application status." : sellerStatus === "rejected" ? "Your application was not approved. Contact support for next steps." : "Apply to become a vendor separately from your buyer account. Product listings become available only after Super Admin approval."}</p>
              </div>
            </div>

            {sellerStatus === "pending" || sellerStatus === "loading" || sellerStatus === "error" || sellerStatus === "suspended" ? (
              <div className="loading-card" role={sellerStatus === "error" ? "alert" : "status"} aria-live="polite">
                {sellerStatus === "pending" ? (
                  <>
                    <strong>Application received</strong>
                    <p>Your vendor application is under review. You do not need to submit it again. We will update your Vendor Centre when the review is complete.</p>
                  </>
                ) : sellerStatus === "suspended" ? (
                  <><strong>Vendor account suspended</strong><p>Your vendor access is suspended. Please contact support for assistance.</p></>
                ) : sellerStatus === "error" ? (
                  <p>{message || "Your application status could not be loaded. Refresh the page or sign in again."}</p>
                ) : (
                  <p>Checking your vendor application status. Please wait…</p>
                )}
              </div>
            ) : (
            <form className="form-stack" onSubmit={onboard}>
              <h3>Identity verification</h3>
              <p>Enter your legal details exactly as shown on your Ghana Card. Your details are used for vendor verification.</p>
              <div className="form-grid">
                <label className="field-label">Legal first name
                  <input value={profile.legalFirstName} onChange={(event) => setProfile({ ...profile, legalFirstName: event.target.value })} autoComplete="given-name" required />
                </label>
                <label className="field-label">Legal surname
                  <input value={profile.legalSurname} onChange={(event) => setProfile({ ...profile, legalSurname: event.target.value })} autoComplete="family-name" required />
                </label>
                <label className="field-label">Date of birth
                  <input type="date" value={profile.dateOfBirth} onChange={(event) => setProfile({ ...profile, dateOfBirth: event.target.value })} required />
                </label>
                <label className="field-label">Ghana Card number
                  <input placeholder="GHA-XXXXXXXXX-X" value={profile.ghanaCardNumber} onChange={(event) => setProfile({ ...profile, ghanaCardNumber: event.target.value.toUpperCase() })} pattern="GHA-[0-9]{9}-[0-9]" title="Use the format GHA-XXXXXXXXX-X" autoComplete="off" required />
                </label>
                <label className="field-label">Phone number
                  <input type="tel" placeholder="+233xxxxxxxxx" value={formatGhanaMobileInput(profile.phone)} onChange={(event) => setProfile({ ...profile, phone: formatGhanaMobileInput(event.target.value) })} autoComplete="tel" inputMode="tel" pattern="[+]233[0-9]{9}" minLength={13} maxLength={13} required />
                </label>
                <label className="field-label">GhanaPostGPS digital address
                  <input placeholder="e.g. GA-123-4567" value={profile.ghanaPostGpsAddress} onChange={(event) => setProfile({ ...profile, ghanaPostGpsAddress: event.target.value.toUpperCase() })} required />
                </label>
              </div>
              <div className="detail-form-note">
                <b>Required identity documents</b>
                <small>Upload the front and back of your Ghana Card and a passport-size photo. Do not upload these documents as public product images.</small>
              </div>
              <label className="field-label">Ghana Card front image
                <input type="file" accept="image/jpeg,image/png,image/webp" onChange={(event) => { void uploadIdentityDocument("ghana-card-front", event.target.files?.[0]); event.target.value = ""; }} />
                <small>{identityDocuments.ghanaCardFront ? "Front image received securely." : "Required — upload a clear front image."}</small>
              </label>
              <label className="field-label">Ghana Card back image
                <input type="file" accept="image/jpeg,image/png,image/webp" onChange={(event) => { void uploadIdentityDocument("ghana-card-back", event.target.files?.[0]); event.target.value = ""; }} />
                <small>{identityDocuments.ghanaCardBack ? "Back image received securely." : "Required — upload a clear back image."}</small>
              </label>
              <label className="field-label">Passport-size photo
                <input type="file" accept="image/jpeg,image/png,image/webp" onChange={(event) => { void uploadIdentityDocument("passport-photo", event.target.files?.[0]); event.target.value = ""; }} />
                <small>{identityDocuments.passportPhoto ? "Passport photo received securely." : "Required — upload a recent passport-size photo."}</small>
              </label>
              <h3>Shop location</h3>
              <p>Tell customers where your shop is located. Provide a town or city and a clear shop address or landmark.</p>
              <div className="form-grid">
                <label className="field-label">Town / city
                  <input placeholder="e.g. Techiman" value={profile.townCity} onChange={(event) => setProfile({ ...profile, townCity: event.target.value })} autoComplete="address-level2" required />
                </label>
                <label className="field-label">Shop location / street address
                  <input placeholder="Street, market, shop number or landmark" value={profile.shopLocation} onChange={(event) => setProfile({ ...profile, shopLocation: event.target.value })} autoComplete="street-address" required />
                </label>
              </div>
              <h3>Store details</h3>
              <label className="field-label">Business type
                <select value={profile.businessType} onChange={(event) => setProfile({ ...profile, businessType: event.target.value as SellerProfile["businessType"] })} required>
                  <option value="retail">Retail</option>
                  <option value="wholesale">Wholesale</option>
                  <option value="suppliers">Suppliers</option>
                  <option value="manufacturers">Manufacturers</option>
                </select>
              </label>
              <input
                placeholder="Store name"
                value={profile.storeName}
                onChange={(event) =>
                  setProfile({ ...profile, storeName: event.target.value })
                }
                required
              />
              <textarea
                placeholder="Store description"
                value={profile.description}
                onChange={(event) =>
                  setProfile({ ...profile, description: event.target.value })
                }
                rows={4}
              />
              <div className="form-grid">
                <input
                  placeholder="Country"
                  value={profile.country}
                  onChange={(event) =>
                    setProfile({ ...profile, country: event.target.value })
                  }
                  required
                />
                <label className="field-label">Region
                  <select value={profile.region} onChange={(event) => setProfile({ ...profile, region: event.target.value })} required>
                    <option value="">Select a region</option>
                    {["Ahafo","Ashanti","Bono","Bono East","Central","Eastern","Greater Accra","North East","Northern","Oti","Savannah","Upper East","Upper West","Volta","Western","Western North"].map((region) => <option key={region} value={region}>{region}</option>)}
                  </select>
                </label>
              </div>
              <label className="field-label">Business registration certificate number (optional)
                <input value={profile.businessCertificateNumber} onChange={(event) => setProfile({ ...profile, businessCertificateNumber: event.target.value })} />
              </label>
              <section className="detail-form-note">
                <b>Optional business documents</b>
                <small>Upload a business registration certificate, tax document, business licence or other supporting document for verification. This is optional and does not prevent you from submitting your application. Documents are intended for private verification, not public product listings. PDF files stay as PDFs; readable raster photos are automatically converted to WebP.</small>
                <label className="field-label">Choose supporting business documents (optional)
                  <input type="file" accept=".pdf,application/pdf,image/*" multiple onChange={(event) => { void uploadBusinessDocuments(Array.from(event.target.files || [])); event.target.value = ""; }} disabled={businessDocumentBusy} />
                </label>
                {businessDocumentBusy && <small>Uploading documents securely…</small>}
                {profile.businessDocumentKeys.length > 0 && <small>{profile.businessDocumentKeys.length} optional document(s) uploaded and attached to your application.</small>}
              </section>
              <label className="field-label">
                <input type="checkbox" checked={profile.consent} onChange={(event) => { setProfile({ ...profile, consent: event.target.checked }); setIdentityAiConsent(event.target.checked); }} required />
                I consent to Kejetia Online Mall using my identity and contact information for vendor verification, including using Google Gemini AI to compare the printed name and date of birth on my Ghana Card when I upload it. This text comparison is not an authenticity check.
              </label>
              <button className="button button-primary" disabled={busy}>
                Submit vendor application
              </button>
            </form>
            )}
          </section>
        )}

        {sellerStatus === "approved" && (
          <section id="vendor-section-shop" className="dashboard-card certificate-verification-card" hidden={activeWorkspaceSection !== "shop"}>
            <div className="card-heading">
              <Store />
              <div>
                <h2>Optional identity verification</h2>
                <p>Skipped Ghana Card verification during registration? Submit it here now or return later. Your identity documents remain private, and a verified badge is not granted until the required review is complete.</p>
              </div>
            </div>
            <div className="form-stack">
              <label className="field-label">Ghana Card number
                <input value={profile.ghanaCardNumber} onChange={(event) => setProfile({ ...profile, ghanaCardNumber: event.target.value.toUpperCase() })} pattern="GHA-[0-9]{9}-[0-9]" title="Use the format GHA-XXXXXXXXX-X" autoComplete="off" placeholder="GHA-XXXXXXXXX-X" />
              </label>
              <label className="legal-consent">
                <input type="checkbox" checked={identityAiConsent} onChange={(event) => setIdentityAiConsent(event.target.checked)} />
                <span>I consent to Google Gemini AI comparing the printed name and date of birth on my Ghana Card with my account details. This is a text match, not an authenticity check.</span>
              </label>
              <div className="form-grid">
                <label className="field-label">Ghana Card front
                  <input type="file" accept="image/jpeg,image/png,image/webp" onChange={(event) => { void uploadIdentityDocument("ghana-card-front", event.target.files?.[0]); event.target.value = ""; }} />
                  <small>{identityDocuments.ghanaCardFront ? "Front image received securely." : "Required to request identity verification."}</small>
                </label>
                <label className="field-label">Ghana Card back
                  <input type="file" accept="image/jpeg,image/png,image/webp" onChange={(event) => { void uploadIdentityDocument("ghana-card-back", event.target.files?.[0]); event.target.value = ""; }} />
                  <small>{identityDocuments.ghanaCardBack ? "Back image received securely." : "Upload the back of the card."}</small>
                </label>
                <label className="field-label">Passport-size photo
                  <input type="file" accept="image/jpeg,image/png,image/webp" onChange={(event) => { void uploadIdentityDocument("passport-photo", event.target.files?.[0]); event.target.value = ""; }} />
                  <small>{identityDocuments.passportPhoto ? "Photo received securely." : "Upload a recent passport-size photo."}</small>
                </label>
              </div>
              <p className="muted">Verification status: {profile.identityVerificationStatus === "pending_review" ? "Pending review" : profile.identityVerificationStatus === "verified" ? "Verified" : "Not verified yet"}.</p>
            </div>
          </section>
        )}
        {sellerStatus === "approved" && (
          <section className="dashboard-card certificate-verification-card" hidden={activeWorkspaceSection !== "shop"}>
          <div className="card-heading">
            <Store />
            <div>
              <h2>Get free business verification</h2>
              <p>Add your business registration certificate number to request free verification for your shop. This is optional and does not replace any existing vendor application requirements.</p>
            </div>
          </div>
          <form className="form-stack" onSubmit={updateBusinessCertificate}>
            <label className="field-label">Business registration certificate number (optional)
              <input value={profile.businessCertificateNumber} onChange={(event) => setProfile({ ...profile, businessCertificateNumber: event.target.value })} maxLength={100} placeholder="Enter your registered business certificate number" />
            </label>
            <small>Our team may review the certificate before awarding a verified business badge. You can add or update this information later.</small>
            <button className="button button-primary" disabled={certificateBusy}>{certificateBusy ? "Saving…" : "Save certificate & request free verification"}</button>
          </form>
          </section>
        )}

        {sellerStatus === "approved" && (
          <>
          <details className="dashboard-card seller-explore-card" hidden={activeWorkspaceSection !== "home"}>
            <summary className="card-heading">
              <Compass aria-hidden="true" />
              <div>
                <h2>Explore &amp; shop marketplace</h2>
                <p>Shop Kejetia Online Mall as a buyer without signing out of your vendor account.</p>
              </div>
            </summary>
            <div className="detail-form-note">
              <b>Your vendor account can browse, too</b>
              <small>Explore listings, save items to your Wishlist, and contact vendors directly to arrange purchases. Your Vendor Centre and shop management remain available when you return.</small>
            </div>
            <div className="form-grid">
              <Link href="/" className="button button-primary"><ShoppingCart size={17} aria-hidden="true" /> Explore products &amp; shop</Link>
            </div>
          </details>
          <section id="vendor-section-home" className="seller-overview-grid" aria-label="Vendor overview" hidden={activeWorkspaceSection !== "home"}>
            <article className="seller-overview-card seller-overview-primary">
              <span>Store status</span><strong>Approved</strong><small>Your shop is active on Kejetia Online Mall</small>
            </article>
            <article className="seller-overview-card">
              <span>Products</span><strong>{products.length}</strong><small>Items in your catalogue</small>
            </article>
            <article className="seller-overview-card">
              <span>Orders</span><strong>{sellerOrdersPagination?.totalItems ?? sellerOrders.length}</strong><small>Orders containing your products</small>
            </article>
            <article className="seller-overview-card">
              <span>Stock alerts</span><strong>{lowStockProducts.length + outOfStockProducts.length}</strong><small>Low or out-of-stock listings, using each listing’s alert threshold</small>
            </article>
            <nav className="seller-quick-links" aria-label="Vendor Centre shortcuts" hidden={activeWorkspaceSection !== "home"}>
              <button type="button" onClick={() => setActiveWorkspaceSection("enquiries")}>Orders &amp; fulfilment</button>
              <button type="button" onClick={() => setActiveWorkspaceSection("listings")}>Add product</button>
              <button type="button" onClick={() => setActiveWorkspaceSection("listings")}>Inventory</button>
              <Link href="/seller/payouts">Customer payments</Link>
            </nav>
          </section>
          <div hidden={activeWorkspaceSection !== "home"}><VendorListingInsights id="vendor-listing-insights-home-title" enabled={sellerStatus === "approved" && activeWorkspaceSection === "home"} /></div>
          <section id="vendor-section-insights" className="dashboard-card seller-overview-card" hidden={activeWorkspaceSection !== "insights"}>
            <div className="card-heading">
              <Store />
              <div>
                <h2>Vendor overview</h2>
                <p>A quick view of your catalogue, stock health and the latest orders available in this workspace.</p>
              </div>
            </div>
            <div className="form-grid">
              <div className="loading-card">
                <small>Products in catalogue</small>
                <h3>{products.length}</h3>
                <small>{activeProducts.length} active listings</small>
              </div>
              <div className="loading-card">
                <small>Low stock</small>
                <h3>{lowStockProducts.length}</h3>
                <small>Products at or below their saved alert threshold</small>
              </div>
              <div className="loading-card">
                <small>Out of stock</small>
                <h3>{outOfStockProducts.length}</h3>
                <small>Products requiring replenishment</small>
              </div>
              <div className="loading-card">
                <small>Orders on this page</small>
                <h3>{sellerOrders.length}</h3>
                <small>{sellerOrdersPagination?.totalItems ?? 0} total orders in the order list</small>
              </div>
            </div>
            <div className="detail-form-note">
              <b>Current-page fulfilment snapshot</b>
              <small>Processing: {currentPageOrderCounts.processing || 0} · Paid: {currentPageOrderCounts.paid || 0} · Packed: {currentPageOrderCounts.packed || 0} · Shipped: {currentPageOrderCounts.shipped || 0} · Out for delivery: {currentPageOrderCounts.out_for_delivery || 0} · Delivered: {currentPageOrderCounts.delivered || 0}</small>
              <small>Order status counts cover only the currently loaded page, not your full order history. Sales and payout totals are not estimated from this limited view.</small>
            </div>
            <div className="form-grid">
              <button type="button" className="button button-soft" onClick={() => setActiveWorkspaceSection("enquiries")}>View orders</button>
              <button type="button" className="button button-soft" onClick={() => setActiveWorkspaceSection("listings")}>Manage inventory</button>
              <Link href="/seller/payouts" className="button button-soft">Customer payments</Link>
            </div>
          </section>
          <div hidden={activeWorkspaceSection !== "insights"}><VendorListingInsights id="vendor-listing-insights-insights-title" enabled={sellerStatus === "approved" && activeWorkspaceSection === "insights"} /></div>
          </>
        )}

        {sellerStatus === "approved" && (
          <section id="vendor-section-enquiries" className="dashboard-card seller-orders-card" hidden={activeWorkspaceSection !== "enquiries"}>
            <div className="card-heading">
              <Store />
              <div>
                <h2>Enquiries &amp; direct deals</h2>
                <p>Reply to interested customers in your secure inbox, or manage direct-deal conversations.</p>
              </div>
            </div>
            <div className="form-grid" aria-label="Customer enquiries">
              <Link href="/messages" className="button button-primary">Open messages inbox</Link>
              <Link href="/seller/direct-deals" className="button button-soft">Manage direct deals</Link>
            </div>
            <div className="card-heading" style={{ marginTop: 24 }}>
              <Store />
              <div>
                <h3>Existing order fulfilment records</h3>
                <p>Previously recorded orders and their delivery updates, where applicable.</p>
              </div>
            </div>

            {sellerOrdersLoading && sellerOrders.length === 0 ? (
              <div className="loading-card" role="status">Loading your orders…</div>
            ) : sellerOrdersMessage ? (
              <div className="loading-card" role="alert">
                <p>{sellerOrdersMessage}</p>
                <button type="button" className="button button-soft" onClick={() => void loadSellerOrders(sellerOrdersPage)}>Try again</button>
              </div>
            ) : sellerOrders.length === 0 ? (
              <div className="loading-card">
                No vendor orders yet. Orders containing your products will appear here after customers place them.
              </div>
            ) : (
              <>
                <div className="inventory-table">
                  {sellerOrders.map((order) => {
                    const tracking = Object.values(order.sellerDeliveryTracking || {})[0];
                    const sellerTotal = order.items.reduce(
                      (sum, item) => sum + (Number(item.unitPrice) || 0) * (Number(item.quantity) || 0),
                      0,
                    );
                    return (
                      <article className="seller-order-row" key={order._id}>
                        <div className="seller-order-heading">
                          <div>
                            <strong>Order #{order._id.slice(-8).toUpperCase()}</strong>
                            <small>Placed {order.createdAt ? new Date(order.createdAt).toLocaleString("en-GH", { dateStyle: "medium", timeStyle: "short" }) : "Date unavailable"}</small>
                          </div>
                          <span className="seller-order-status">{order.status.replaceAll("_", " ")}</span>
                        </div>
                        <div className="seller-order-items">
                          {order.items.map((item, index) => (
                            <div className="seller-order-item" key={`${order._id}-${index}`}>
                              <span>{item.name}</span>
                              <small>{item.quantity} × GHS {(Number(item.unitPrice) || 0).toFixed(2)}</small>
                            </div>
                          ))}
                        </div>
                        <div className="seller-order-summary">
                          <strong>Your items: GHS {sellerTotal.toFixed(2)}</strong>
                          {tracking?.status && <span>Delivery: {tracking.status.replaceAll("_", " ")}</span>}
                        </div>
                        {order.shipping && (
                          <div className="detail-form-note">
                            <b>Buyer delivery details</b>
                            <small>Recipient: {order.shipping.fullName || "Not provided"}</small>
                            {order.shipping.phone && <small>Phone: {order.shipping.phone}</small>}
                            <small>
                              Address: {[order.shipping.addressLine1, order.shipping.addressLine2, order.shipping.city, order.shipping.region, order.shipping.country].filter(Boolean).join(", ") || "Not provided"}
                            </small>
                          </div>
                        )}
                        <div className="detail-form-note">
                          <b>Delivery management</b>
                          <small>Updates are accepted only after verified payment. Handover requires driver/rider and route details; marking delivered requires a prior handover.</small>
                          {(() => {
                            const draft = getTrackingDraft(order);
                            const updateDraft = (field: keyof typeof draft, value: string) => setTrackingDrafts((current) => ({
                              ...current,
                              [order._id]: { ...getTrackingDraft(order), [field]: value },
                            }));
                            const alreadyDelivered = tracking?.status === "delivered";
                            return (
                              <div className="form-stack">
                                <label className="field-label">Delivery stage
                                  <select value={draft.status} onChange={(event) => updateDraft("status", event.target.value)} disabled={alreadyDelivered || trackingBusyId === order._id}>
                                    <option value="pending_delivery">Preparing for delivery</option>
                                    <option value="handed_to_driver">Handed to driver / rider</option>
                                    <option value="delivered">Mark vendor shipment delivered</option>
                                  </select>
                                </label>
                                {draft.status !== "pending_delivery" && (
                                  <div className="form-grid">
                                    <label className="field-label">Driver / rider full name
                                      <input value={draft.senderName} onChange={(event) => updateDraft("senderName", event.target.value)} maxLength={120} required />
                                    </label>
                                    <label className="field-label">Driver / rider phone
                                      <input value={draft.senderPhone} onChange={(event) => updateDraft("senderPhone", event.target.value)} maxLength={40} required />
                                    </label>
                                    <label className="field-label">Vehicle registration
                                      <input value={draft.vehicle} onChange={(event) => updateDraft("vehicle", event.target.value)} maxLength={40} required />
                                    </label>
                                    <label className="field-label">Expected delivery time
                                      <input value={draft.deliveryTime} onChange={(event) => updateDraft("deliveryTime", event.target.value)} maxLength={80} placeholder="e.g. 2 Nov, 4:30 PM" required />
                                    </label>
                                    <label className="field-label">Dispatch location
                                      <input value={draft.from} onChange={(event) => updateDraft("from", event.target.value)} maxLength={160} required />
                                    </label>
                                    <label className="field-label">Destination
                                      <input value={draft.to} onChange={(event) => updateDraft("to", event.target.value)} maxLength={160} required />
                                    </label>
                                  </div>
                                )}
                                <label className="field-label">Delivery note (optional)
                                  <textarea value={draft.note} onChange={(event) => updateDraft("note", event.target.value)} rows={2} maxLength={300} />
                                </label>
                                <button type="button" className="button button-primary" disabled={alreadyDelivered || trackingBusyId === order._id} onClick={() => void saveDeliveryTracking(order)}>
                                  {trackingBusyId === order._id ? "Saving update…" : "Save delivery update"}
                                </button>
                                {alreadyDelivered && <small>This shipment is already marked delivered. Its status cannot be moved backwards.</small>}
                              </div>
                            );
                          })()}
                        </div>
                        {tracking && (
                          <div className="detail-form-note">
                            <b>Your delivery update</b>
                            <small>
                              {[tracking.senderName && `Driver: ${tracking.senderName}`, tracking.senderPhone && `Contact: ${tracking.senderPhone}`, tracking.vehicle && `Vehicle: ${tracking.vehicle}`, tracking.deliveryTime && `Delivery time: ${tracking.deliveryTime}`, tracking.from && `From: ${tracking.from}`, tracking.to && `To: ${tracking.to}`].filter(Boolean).join(" · ") || "No dispatch details have been recorded yet."}
                            </small>
                            {tracking.note && <small>{tracking.note}</small>}
                            {tracking.updatedAt && <small>Updated {new Date(tracking.updatedAt).toLocaleString("en-GH", { dateStyle: "medium", timeStyle: "short" })}</small>}
                          </div>
                        )}
                      </article>
                    );
                  })}
                </div>
                <div className="seller-orders-pagination">
                  <small>
                    Showing page {sellerOrdersPagination?.page || sellerOrdersPage} of {sellerOrdersPagination?.totalPages || 1}
                    {" · "}{sellerOrdersPagination?.totalItems || 0} order(s)
                  </small>
                  <div>
                    <button type="button" className="button button-soft" disabled={!sellerOrdersPagination?.hasPreviousPage || sellerOrdersLoading} onClick={() => void loadSellerOrders(sellerOrdersPage - 1)}>Previous</button>
                    <button type="button" className="button button-soft" disabled={!sellerOrdersPagination?.hasNextPage || sellerOrdersLoading} onClick={() => void loadSellerOrders(sellerOrdersPage + 1)}>Next</button>
                  </div>
                </div>
                {sellerOrdersLoading && <small role="status">Updating order list…</small>}
              </>
            )}
          </section>
        )}

        {sellerStatus === "approved" && (
          <div className="seller-dashboard">
          <section id="vendor-section-listings" className="dashboard-card" hidden={activeWorkspaceSection !== "listings"}>
            <div className="card-heading">
              <PackagePlus />
              <div>
                <h2>Add a product</h2>
                <p>Stock and pricing are stored on the server.</p>
              </div>
            </div>

            {!showManualListing ? (
              <div className="seller-listing-choice-wrap">
                <div className="seller-listing-choice-card seller-listing-choice-ai">
                  <div className="seller-listing-choice-icon"><Sparkles size={23} aria-hidden="true" /></div>
                  <div className="seller-listing-choice-content">
                    <h3>Kejetia AI Assist</h3>
                    <p>Type a few words about what you are selling. Kejetia AI Assist drafts the title, description and category for you to check and change.</p>
                    <small>Your listing is free to post. Nothing is saved until you review the draft and press Save product.</small>
                    <div className="kj-ai-assist-box">
                      <label className="field-label" htmlFor="kj-ai-notes">What are you selling?</label>
                      <textarea id="kj-ai-notes" maxLength={600} value={aiNotes} onChange={(event) => setAiNotes(event.target.value)} placeholder="e.g. Samsung A54 128GB, used, with charger and box" />
                      <button type="button" className="seller-listing-ai-button" onClick={() => void runListingAssist()} disabled={aiBusy}>
                        {aiBusy ? "Writing your draft…" : "Write my listing"}
                      </button>
                      {aiMessage && <div className="seller-listing-ai-notice" role="alert"><span>{aiMessage}</span></div>}
                    </div>
                  </div>
                </div>
                <div className="seller-listing-choice-card">
                  <div className="seller-listing-choice-icon seller-listing-choice-icon-manual"><Tag size={23} aria-hidden="true" /></div>
                  <div className="seller-listing-choice-content">
                    <h3>Fill it in yourself</h3>
                    <p>Go straight to the category and listing form and write everything yourself.</p>
                    <button type="button" className="seller-listing-manual-button" onClick={() => { setAiDraftApplied(false); setShowManualListing(true); }}>
                      Fill in manually
                    </button>
                  </div>
                </div>
              </div>
            ) : (
              <>
                <div className="seller-listing-manual-heading">
                  <div>
                    <h3>Fill in your listing</h3>
                    <p>{aiDraftApplied ? "Kejetia AI Assist wrote the name, description and category below. Check every detail, then add your price, stock and genuine photos." : "Your listing is free to post. Add accurate details and genuine product photos."}</p>
                  </div>
                  <button type="button" className="seller-listing-back-button" onClick={() => setShowManualListing(false)}>Back to options</button>
                </div>
                <form className="form-stack" onSubmit={addProduct}>
              <input
                placeholder="Product name"
                value={product.name}
                onChange={(event) =>
                  setProduct({ ...product, name: event.target.value })
                }
                required
              />
              <textarea
                placeholder="Product description"
                value={product.description}
                onChange={(event) =>
                  setProduct({ ...product, description: event.target.value })
                }
                rows={5}
                maxLength={4000}
                required
              />
              <small className="checkout-note">Write a clear, accurate description including key features, intended use, materials or specifications, what is included, and any important limitations. Maximum 4,000 characters.</small>

              <div className="form-grid">
                <select
                  aria-label="Product category"
                  value={normalizeMarketplaceCategory(product.category)}
                  onChange={(event) =>
                    setProduct({ ...product, category: event.target.value })
                  }
                  required
                >
                  <option value="">Select category</option>
                  {MARKETPLACE_CATEGORY_NAMES.map((category) => (
                    <option key={category} value={category}>{category}</option>
                  ))}
                </select>
                <label className="field-label">Region (optional)
                  <select value={product.region} onChange={(event) => setProduct({ ...product, region: event.target.value })}>
                    <option value="">Choose a region</option>
                    {["Ahafo", "Ashanti", "Bono", "Bono East", "Central", "Eastern", "Greater Accra", "North East", "Northern", "Oti", "Savannah", "Upper East", "Upper West", "Volta", "Western", "Western North"].map((item) => <option key={item} value={item}>{item}</option>)}
                  </select>
                </label>
                <label className="field-label">Town or city (optional)
                  <input value={product.town} onChange={(event) => setProduct({ ...product, town: event.target.value })} maxLength={80} placeholder="e.g. Techiman" />
                </label>
                <input
                  placeholder="Price (GHS)"
                  type="number"
                  min="0.01"
                  step="0.01"
                  value={product.price}
                  onChange={(event) =>
                    setProduct({ ...product, price: event.target.value })
                  }
                  required
                />
                <div className="loading-card" role="status" aria-live="polite">
                  <strong>Smart promotion recommendation: {promotionLabels[recommendedPromotion] || "Choose a promotion"}</strong>
                  <p>Rule-based suggestion using the product details entered so far. It is not a sales prediction. You remain in control, and no discount is applied unless you select a discount promotion and enter a percentage.</p>
                  <button type="button" className="button button-soft" onClick={() => setProduct({ ...product, promotionType: recommendedPromotion, discountPercent: ["flash_sale", "limited_time_discount", "percentage_off_sale"].includes(recommendedPromotion) ? product.discountPercent : "" })}>
                    Use recommendation
                  </button>
                </div>
                <label className="field-label">Promotion
                  <select value={product.promotionType} onChange={(event) => { const promotionType = event.target.value; const isDiscountPromotion = ["flash_sale", "limited_time_discount", "percentage_off_sale"].includes(promotionType); const isUntimedPromotion = promotionType === "none" || promotionType === "new_arrivals"; setProduct({ ...product, promotionType, discountPercent: isDiscountPromotion ? product.discountPercent : "", promotionStartsAt: isUntimedPromotion ? "" : product.promotionStartsAt, promotionEndsAt: isUntimedPromotion ? "" : product.promotionEndsAt }); }}>
                    <option value="none">No promotion</option>
                    <option value="flash_sale">Flash Sale</option>
                    <option value="limited_time_discount">Limited-Time Discount</option>
                    <option value="percentage_off_sale">Percentage-Off Sale</option>
                    <option value="akwasidae">Akwasidae Promo</option>
                    <option value="bronya_akyedɛ">Bronya Akyedeɛ Promo</option>
                    <option value="otekokooso">Otekokooso Promo</option>
                    <option value="opemsuo">Opemsuo Promo</option>
                    <option value="black_friday">Black Friday</option>
                    <option value="lucky_day_sales">Lucky Day Sales</option>
                    <option value="akwaaba_promo">Akwaaba Promo</option>
                    <option value="christmas">Christmas Offers</option>
                    <option value="eid">Happy Eid</option>
                    <option value="ramadan">Ramadan Offers</option>
                    <option value="new_arrivals">New Arrivals</option>
                  </select>
                  <small>Free promotion. The system can recommend a suitable option, but you choose which one to use.</small>
                </label>
                <label className="field-label">Promotion start date
                  <input type="datetime-local" value={product.promotionStartsAt} onChange={(event) => setProduct({ ...product, promotionStartsAt: event.target.value })} disabled={product.promotionType === "none" || product.promotionType === "new_arrivals"} />
                </label>
                <label className="field-label">Promotion end date
                  <input type="datetime-local" value={product.promotionEndsAt} onChange={(event) => setProduct({ ...product, promotionEndsAt: event.target.value })} disabled={product.promotionType === "none" || product.promotionType === "new_arrivals"} />
                  <small>Promotions expire within 14 days. New Arrivals runs for 14 days from when you save it.</small>
                </label>
                <label className="field-label">Discount (%) — for discount promotions only
                  <input placeholder="e.g. 10 for 10% off" type="number" min="0" max="99.99" step="0.01" value={product.discountPercent} onChange={(event) => setProduct({ ...product, discountPercent: event.target.value })} disabled={!["flash_sale", "limited_time_discount", "percentage_off_sale"].includes(product.promotionType)} />
                  <small>Other promotions do not reduce the price automatically.</small>
                </label>
                <input
                  placeholder="Stock"
                  type="number"
                  min="0"
                  step="1"
                  value={product.stock}
                  onChange={(event) =>
                    setProduct({ ...product, stock: event.target.value })
                  }
                  required
                />
              </div>

              <div className="detail-form-note">
                <b>Product gallery</b>
                <small>
                  Add up to 5 separate image URLs. The first photo is used as
                  the main product image.
                </small>
              </div>

              <div className="photo-url-list">
                {product.images.map((image, index) => (
                  <div className="photo-url-row" key={index}>
                    <label>
                      Photo {index + 1} {index === 0 ? "(main)" : ""}
                      <input
                        type="url"
                        placeholder="Paste image URL or upload below"
                        value={image}
                        onChange={(event) =>
                          setProduct({
                            ...product,
                            images: product.images.map((url, imageIndex) =>
                              imageIndex === index
                                ? event.target.value
                                : url,
                            ),
                          })
                        }
                      />
                      <input
                        type="file"
                        accept="image/*"
                        aria-label={`Upload product photo ${index + 1}`}
                        onChange={(event) =>
                          void uploadPhoto(index, event.target.files?.[0])
                        }
                        disabled={uploadingPhoto !== null}
                      />
                      <small>Choose a readable photo up to 15 MB. Images are automatically resized and converted to optimized WebP.</small>
                      {uploadingPhoto === index && (
                        <small>Uploading to Cloudflare R2…</small>
                      )}
                    </label>
                    {product.images.length > 1 && (
                      <button
                        type="button"
                        className="button button-soft photo-remove"
                        onClick={() =>
                          setProduct({
                            ...product,
                            images: product.images.filter(
                              (_, imageIndex) => imageIndex !== index,
                            ),
                          })
                        }
                      >
                        Remove
                      </button>
                    )}
                  </div>
                ))}
              </div>

              {product.images.length < 5 && (
                <button
                  type="button"
                  className="button button-soft"
                  onClick={() =>
                    setProduct({
                      ...product,
                      images: [...product.images, ""],
                    })
                  }
                >
                  + Add photo ({product.images.length}/5)
                </button>
              )}

              <div className="form-grid">
                <label className="field-label">
                  Available sizes
                  <input
                    placeholder="S, M, L, 40, 41"
                    value={product.sizes}
                    onChange={(event) =>
                      setProduct({ ...product, sizes: event.target.value })
                    }
                  />
                </label>
                <label className="field-label">
                  Available colours
                  <input
                    placeholder="Black, White, Blue"
                    value={product.colors}
                    onChange={(event) =>
                      setProduct({ ...product, colors: event.target.value })
                    }
                  />
                </label>
                <label className="field-label">
                  Brand
                  <input
                    placeholder="Brand name"
                    value={product.brand}
                    onChange={(event) =>
                      setProduct({ ...product, brand: event.target.value })
                    }
                  />
                </label>
                <label className="field-label">
                  SKU / product code
                  <input
                    placeholder="Optional SKU"
                    value={product.sku}
                    onChange={(event) =>
                      setProduct({ ...product, sku: event.target.value })
                    }
                  />
                </label>
                <label className="field-label">
                  Condition
                  <select
                    value={product.condition}
                    onChange={(event) =>
                      setProduct({ ...product, condition: event.target.value })
                    }
                  >
                    <option>New</option>
                    <option>Used - like new</option>
                    <option>Used - good</option>
                    <option>Refurbished</option>
                  </select>
                </label>
                <label className="field-label">
                  Warranty
                  <input
                    placeholder="e.g. 12-month warranty"
                    value={product.warranty}
                    onChange={(event) =>
                      setProduct({ ...product, warranty: event.target.value })
                    }
                  />
                </label>
                <label className="field-label">
                  Delivery information
                  <input
                    placeholder="e.g. 2-4 working days"
                    value={product.shippingInfo}
                    onChange={(event) =>
                      setProduct({
                        ...product,
                        shippingInfo: event.target.value,
                      })
                    }
                  />
                </label>
              </div>

              <button className="button button-primary" disabled={busy}>
                Save product
              </button>
                </form>
              </>
            )}
          </section>
          </div>
        )}

        {sellerStatus === "approved" && (
          <>
          <section id="vendor-section-promote" className="dashboard-card" hidden={activeWorkspaceSection !== "promote"}>
            <div className="card-heading"><Tag /><div><h2>Promote your listings</h2><p>Manage paid campaigns and sponsored placements using the existing promotions workflow.</p></div></div>
            <div className="form-grid">
              <Link href="/advertise" className="button button-primary">Ads &amp; promotions</Link>
              <button type="button" className="button button-soft" onClick={() => {
                setActiveWorkspaceSection("listings");
              }}>Choose a listing to boost</button>
            </div>
          </section>
          <section id="seller-inventory" className="dashboard-card inventory-card" hidden={activeWorkspaceSection !== "listings"}>
          <div className="card-heading">
            <Store />
            <div>
              <h2>Your inventory</h2>
              <p>
                Live products associated with your approved vendor account.
              </p>
            </div>
          </div>

          {products.length === 0 ? (
            <div className="loading-card">
              No inventory yet, or vendor approval is still pending.
            </div>
          ) : (
            <>
            <div className="kj-inventory-tools">
              <label className="field-label" htmlFor="kj-inventory-search">Search your listings</label>
              <input id="kj-inventory-search" type="search" value={inventorySearch} onChange={(event) => setInventorySearch(event.target.value)} placeholder="Search by name or category" />
              <div className="kj-inventory-tabs" role="group" aria-label="Show listings">
                {inventoryTabs.map((tab) => (
                  <button type="button" key={tab.id} aria-pressed={inventoryFilter === tab.id} onClick={() => setInventoryFilter(tab.id)}>{tab.label} ({tab.count})</button>
                ))}
              </div>
            </div>
            {visibleInventory.length === 0 && <div className="loading-card" role="status">No listings match this search or filter.</div>}
            <div className="inventory-table">
              {visibleInventory.map((item) => (
                <div className="inventory-row" key={item._id}>
                  <span className="kj-inventory-row-head">
                    {/* eslint-disable-next-line @next/next/no-img-element -- small vendor thumbnail from approved image storage */}
                    {(item.images?.[0] || item.image) ? <img className="kj-inventory-thumb" src={item.images?.[0] || item.image} alt="" loading="lazy" width={52} height={52} /> : <i className="kj-inventory-thumb" aria-hidden="true" />}
                    <span>
                      <b>{item.name}</b>
                      <small>{item.category} · {item.status}</small>
                      <small>{isOutOfStock(item) ? "Out of stock" : isLowStock(item) ? "Low stock" : "Stock healthy"}</small>
                    </span>
                  </span>
                  <b>GHS {item.price.toFixed(2)}</b>
                  {item.status !== "archived" && (
                    <div className="kj-inventory-quick">
                      <span className="kj-stock-stepper" role="group" aria-label={`Stock for ${item.name}`}>
                        <button type="button" aria-label={`Remove one from stock: ${item.name}`} disabled={inventoryBusyId === item._id || item.stock <= 0} onClick={() => void adjustStock(item, -1)}>−</button>
                        <output aria-live="polite">{item.stock} in stock</output>
                        <button type="button" aria-label={`Add one to stock: ${item.name}`} disabled={inventoryBusyId === item._id} onClick={() => void adjustStock(item, 1)}>+</button>
                      </span>
                      {item.status === "active" && <button type="button" className="kj-boost-button" aria-expanded={boostOpenId === item._id} onClick={() => setBoostOpenId((current) => current === item._id ? null : item._id)}>Boost</button>}
                    </div>
                  )}
                  {boostOpenId === item._id && item.status === "active" && (
                    <div className="kj-boost-panel">
                      <strong>Boost this listing as a Sponsored product</strong>
                      <span>It appears among the product cards with a Sponsored tag. Kejetia Market reviews it first; you pay only after approval, from Ads &amp; promotions. It starts about a day after you send it.</span>
                      <div className="kj-boost-choices">
                        <button type="button" className="button button-primary" disabled={boostBusyId === item._id} onClick={() => void boostListing(item, 7)}>{boostBusyId === item._id ? "Sending…" : "7 days · GH₵35"}</button>
                        <button type="button" className="button button-soft" disabled={boostBusyId === item._id} onClick={() => void boostListing(item, 30)}>30 days · GH₵120</button>
                      </div>
                      {boostNotes[item._id] && <span role="status">{boostNotes[item._id]} <Link href="/advertise" className="text-link">Open Ads &amp; promotions</Link></span>}
                    </div>
                  )}
                  {item.status !== "archived" && (
                    <div className="form-grid">
                      <button type="button" className="button button-soft" onClick={() => beginProductDetailsEdit(item)} disabled={productDetailsBusyId === item._id}>
                        Edit details
                      </button>
                      <button type="button" className="button button-soft" disabled={productStatusBusyId === item._id} onClick={() => void changeProductStatus(item, item.status === "paused" ? "active" : "paused")}>
                        {productStatusBusyId === item._id ? "Updating…" : item.status === "paused" ? "Resume listing" : "Pause listing"}
                      </button>
                      <button type="button" className="button button-soft" disabled={productArchiveBusyId === item._id} onClick={() => void archiveProduct(item)}>
                        {productArchiveBusyId === item._id ? "Archiving…" : "Archive product"}
                      </button>
                    </div>
                  )}
                  {item.status === "archived" && <p className="checkout-note">Archived — hidden from the marketplace; order history is preserved.</p>}
                  {productDetailsEditId === item._id && productDetailsEdits[item._id] && item.status !== "archived" && (
                    <div className="form-stack">
                      <label className="field-label">Product name
                        <input maxLength={160} value={productDetailsEdits[item._id].name} onChange={(event) => setProductDetailsEdits((current) => ({ ...current, [item._id]: { ...current[item._id], name: event.target.value } }))} />
                      </label>
                      <label className="field-label">Description
                        <textarea rows={4} maxLength={4000} value={productDetailsEdits[item._id].description} onChange={(event) => setProductDetailsEdits((current) => ({ ...current, [item._id]: { ...current[item._id], description: event.target.value } }))} />
                      </label>
                      <label className="field-label">Price (GHS)
                        <input type="number" min="0.01" step="0.01" value={productDetailsEdits[item._id].price} onChange={(event) => setProductDetailsEdits((current) => ({ ...current, [item._id]: { ...current[item._id], price: event.target.value } }))} />
                      </label>
                      <label className="field-label">Product photo URLs (one per line, up to five)
                        <textarea rows={3} value={productDetailsEdits[item._id].images} onChange={(event) => setProductDetailsEdits((current) => ({ ...current, [item._id]: { ...current[item._id], images: event.target.value } }))} placeholder="https://…" />
                      </label>
                      {productDetailsEdits[item._id].images.split(/\r?\n/).filter((url) => url.trim()).length > 1 && (
                        <div className="kj-inventory-tabs" role="group" aria-label="Choose the cover photo">
                          {productDetailsEdits[item._id].images.split(/\r?\n/).filter((url) => url.trim()).map((url, photoIndex) => (
                            <button type="button" key={url + photoIndex} aria-pressed={photoIndex === 0} onClick={() => makeCoverPhoto(item._id, photoIndex)}>{photoIndex === 0 ? "Cover photo" : `Use photo ${photoIndex + 1} as cover`}</button>
                          ))}
                        </div>
                      )}
                      <div className="form-grid">
                        {[0, 1, 2, 3, 4].map((photoIndex) => (
                          <label className="field-label" key={photoIndex}>Upload/replace photo {photoIndex + 1}
                            <input type="file" accept="image/jpeg,image/png,image/webp,image/avif,image/gif" onChange={(event) => { void uploadExistingProductPhoto(item, photoIndex, event.target.files?.[0]); event.currentTarget.value = ""; }} disabled={uploadingPhoto === photoIndex} />
                          </label>
                        ))}
                      </div>
                      <div className="form-grid">
                        <button type="button" className="button button-primary" disabled={productDetailsBusyId === item._id || uploadingPhoto !== null} onClick={() => void saveProductDetails(item)}>
                          {productDetailsBusyId === item._id ? "Saving…" : "Save product details"}
                        </button>
                        <button type="button" className="button button-soft" onClick={() => setProductDetailsEditId(null)} disabled={productDetailsBusyId === item._id}>Cancel</button>
                      </div>
                      <small className="checkout-note">Photo uploads are optimized on the server. Price changes preserve a valid active discount or ask you to end the existing promotion first.</small>
                    </div>
                  )}
                  <div className="form-grid">
                    <label className="field-label">Available stock
                      <input
                        type="number"
                        min="0"
                        step="1"
                        value={inventoryEdits[item._id]?.stock ?? String(item.stock)}
                        onChange={(event) => setInventoryEdits((current) => ({
                          ...current,
                          [item._id]: {
                            stock: event.target.value,
                            threshold: current[item._id]?.threshold ?? String(getLowStockThreshold(item)),
                          },
                        }))}
                      />
                    </label>
                    <label className="field-label">Low-stock alert at
                      <input
                        type="number"
                        min="1"
                        step="1"
                        value={inventoryEdits[item._id]?.threshold ?? String(getLowStockThreshold(item))}
                        onChange={(event) => setInventoryEdits((current) => ({
                          ...current,
                          [item._id]: {
                            stock: current[item._id]?.stock ?? String(item.stock),
                            threshold: event.target.value,
                          },
                        }))}
                      />
                    </label>
                    <button
                      type="button"
                      className="button button-soft"
                      disabled={inventoryBusyId === item._id}
                      onClick={() => void saveInventory(item)}
                    >
                      {inventoryBusyId === item._id ? "Saving…" : "Save stock"}
                    </button>
                  </div>
                  <div className="form-grid">
                    <label className="field-label">Promotion
                      <select value={getPromotionEdit(item).type} onChange={(event) => {
                        const type = event.target.value;
                        const currentEdit = getPromotionEdit(item);
                        const isUntimedPromotion = type === "none" || type === "new_arrivals";
                        setPromotionEdits((current) => ({ ...current, [item._id]: { ...currentEdit, type, discountPercent: ["flash_sale", "limited_time_discount", "percentage_off_sale"].includes(type) ? currentEdit.discountPercent : "", startsAt: isUntimedPromotion ? "" : currentEdit.startsAt, endsAt: isUntimedPromotion ? "" : currentEdit.endsAt } }));
                      }}>
                        <option value="none">No promotion</option>
                        <option value="flash_sale">Flash Sale</option>
                        <option value="limited_time_discount">Limited-Time Discount</option>
                        <option value="percentage_off_sale">Percentage-Off Sale</option>
                        <option value="akwasidae">Akwasidae Promo</option>
                        <option value="bronya_akyedɛ">Bronya Akyedeɛ Promo</option>
                        <option value="otekokooso">Otekokooso Promo</option>
                        <option value="opemsuo">Opemsuo Promo</option>
                        <option value="black_friday">Black Friday</option>
                        <option value="lucky_day_sales">Lucky Day Sales</option>
                        <option value="akwaaba_promo">Akwaaba Promo</option>
                        <option value="christmas">Christmas Offers</option>
                        <option value="eid">Happy Eid</option>
                        <option value="ramadan">Ramadan Offers</option>
                        <option value="new_arrivals">New Arrivals</option>
                      </select>
                    </label>
                    <label className="field-label">Promotion start
                      <input type="datetime-local" value={getPromotionEdit(item).startsAt} disabled={["none", "new_arrivals"].includes(getPromotionEdit(item).type)} onChange={(event) => setPromotionEdits((current) => ({ ...current, [item._id]: { ...getPromotionEdit(item), startsAt: event.target.value } }))} />
                    </label>
                    <label className="field-label">Promotion end
                      <input type="datetime-local" value={getPromotionEdit(item).endsAt} disabled={["none", "new_arrivals"].includes(getPromotionEdit(item).type)} onChange={(event) => setPromotionEdits((current) => ({ ...current, [item._id]: { ...getPromotionEdit(item), endsAt: event.target.value } }))} />
                    </label>
                    <label className="field-label">Discount (%)
                      <input type="number" min="0.01" max="99.99" step="0.01" value={getPromotionEdit(item).discountPercent} disabled={!["flash_sale", "limited_time_discount", "percentage_off_sale"].includes(getPromotionEdit(item).type)} onChange={(event) => setPromotionEdits((current) => ({ ...current, [item._id]: { ...getPromotionEdit(item), discountPercent: event.target.value } }))} />
                    </label>
                    <button type="button" className="button button-primary" disabled={promotionBusyId === item._id} onClick={() => void savePromotion(item)}>
                      {promotionBusyId === item._id ? "Saving…" : "Save promotion"}
                    </button>
                    {item.promotion?.status === "active" && (
                      <button type="button" className="button button-soft" disabled={promotionBusyId === item._id} onClick={() => void endPromotion(item)}>
                        End promotion
                      </button>
                    )}
                    <small>Discounts apply only to discount promotions. Timed promotions must end within 14 days. New Arrivals runs for 14 days from when you save it.</small>
                  </div>
                </div>
              ))}
            </div>
            </>
          )}
          </section>
          </>
        )}

        {message && <div className="form-message">{message}</div>}
      </div>
    </main>
  );
}
