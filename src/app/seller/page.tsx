"use client";

import { FormEvent, useEffect, useState } from "react";
import Link from "next/link";
import { ArrowLeft, PackagePlus, Store } from "lucide-react";
import { prepareImageFileForUpload } from "@/lib/image-client";

type Product = {
  _id: string;
  name: string;
  price: number;
  discountPercent?: number;
  stock: number;
  status: string;
  category: string;
  images?: string[];
  sizes?: string[];
  colors?: string[];
};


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
  price: string;
  discountPercent: string;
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

const initialProduct: ProductForm = {
  name: "",
  description: "",
  category: "",
  price: "",
  discountPercent: "",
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
  const [sellerOrders, setSellerOrders] = useState<SellerOrder[]>([]);
  const [sellerOrdersPage, setSellerOrdersPage] = useState(1);
  const [sellerOrdersPagination, setSellerOrdersPagination] = useState<SellerOrderPagination | null>(null);
  const [sellerOrdersLoading, setSellerOrdersLoading] = useState(false);
  const [sellerOrdersMessage, setSellerOrdersMessage] = useState("");
  const [sellerStatus, setSellerStatus] = useState("loading");
  const [identityDocuments, setIdentityDocuments] = useState({ ghanaCardFront: false, ghanaCardBack: false, passportPhoto: false });
  const [profile, setProfile] = useState<SellerProfile>({
    legalFirstName: "",
    legalSurname: "",
    dateOfBirth: "",
    ghanaCardNumber: "",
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
  const [uploadingPhoto, setUploadingPhoto] = useState<number | null>(null);
  const [certificateBusy, setCertificateBusy] = useState(false);
  const [businessDocumentBusy, setBusinessDocumentBusy] = useState(false);

  async function loadSellerOrders(page = 1) {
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
        setSellerOrdersMessage(data.error || "Unable to load seller orders.");
        return;
      }
      setSellerOrders(Array.isArray(data.items) ? data.items : []);
      setSellerOrdersPagination(data.pagination || null);
      setSellerOrdersPage(page);
    } catch {
      setSellerOrdersMessage("Seller orders could not be loaded. Check your connection and try again.");
    } finally {
      setSellerOrdersLoading(false);
    }
  }

  async function load() {
    try {
      const statusResponse = await fetch("/api/seller/onboard", { cache: "no-store" });
      const statusData = await statusResponse.json().catch(() => ({}));
      if (!statusResponse.ok) {
        setSellerStatus("not_applied");
        setMessage(statusData.error || "Unable to check your seller application status.");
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
      else setMessage(data.error || "Unable to load your approved seller inventory.");
    } catch {
      setMessage("Unable to load seller inventory. Please try again.");
    }
  }

  // Load the authenticated seller workspace once on mount.
  // eslint-disable-next-line react-hooks/exhaustive-deps
  useEffect(() => {
    void load();
  }, []);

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
      setMessage("Photo converted and optimized for Kejetia Market Online Shopping Mall.");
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
    } catch {
      setMessage("Unable to submit seller application. Please try again.");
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
    setMessage("Uploading identity document securely…");
    const body = new FormData();
    body.append("file", file);
    body.append("documentType", documentType);
    try {
      let response = await fetch("/api/seller/business-documents", { method: "POST", body });
      let data = await response.json().catch(() => ({}));
      if (!response.ok && response.status === 415) {
        const convertedFile = await prepareImageFileForUpload(file, "document");
        const retryBody = new FormData();
        retryBody.append("file", convertedFile);
        retryBody.append("documentType", documentType);
        response = await fetch("/api/seller/business-documents", { method: "POST", body: retryBody });
        data = await response.json().catch(() => ({}));
      }
      if (!response.ok) throw new Error(data.error || "Identity document upload failed.");
      setIdentityDocuments((current) => ({
        ...current,
        ...(documentType === "ghana-card-front" ? { ghanaCardFront: true } : {}),
        ...(documentType === "ghana-card-back" ? { ghanaCardBack: true } : {}),
        ...(documentType === "passport-photo" ? { passportPhoto: true } : {}),
      }));
      setMessage("Identity document uploaded securely.");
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

  async function addProduct(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setBusy(true);
    setMessage("");

    const payload = {
      ...product,
      price: Number(product.price),
      discountPercent: Number(product.discountPercent || 0),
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
          <ArrowLeft size={16} /> Kejetia Market Online Shopping Mall
        </Link>

        <div className="page-title">
          <div>
            <span className="section-kicker">SELLER CENTRE</span>
            <h1>Build your shop.</h1>
            <p>
              {sellerStatus === "approved" ? "Manage your shop, orders and inventory from one place." : "Track your seller application and manage your shop setup."}
            </p>
          </div>
          <Link href="/account" className="button button-soft">
            Account
          </Link>
          {sellerStatus === "approved" && (
            <Link href="/seller/payouts" className="button button-soft">
              Earnings &amp; payouts
            </Link>
          )}
        </div>

        {sellerStatus === "pending" && (
          <section className="seller-review-panel">
            <div className="seller-review-icon"><Store size={26} /></div>
            <div className="seller-review-content">
              <span className="seller-status-label">APPLICATION RECEIVED</span>
              <h2>Your shop is being reviewed</h2>
              <p>Your seller application has been received. Our team will review the submitted details and identity documents before enabling product listings.</p>
              <div className="seller-review-steps">
                <span className="seller-review-step is-complete">Registration completed</span>
                <span className="seller-review-step is-current">Verification in progress</span>
                <span className="seller-review-step">Seller access after approval</span>
              </div>
              <div className="seller-review-actions">
                <Link href="/" className="button button-primary">Continue shopping</Link>
                <Link href="/account" className="button button-soft">Account settings</Link>
              </div>
            </div>
          </section>
        )}

        {sellerStatus === "loading" && (
          <section className="dashboard-card"><div className="loading-card" role="status">Loading your seller workspace…</div></section>
        )}

        {["not_applied", "not_seller", "rejected"].includes(sellerStatus) && (
          <section className="dashboard-card">
            <div className="card-heading">
              <Store />
              <div>
                <h2>{sellerStatus === "pending" || sellerStatus === "loading" ? "Seller application status" : sellerStatus === "rejected" ? "Seller application" : "Apply to become a seller"}</h2>
                <p>{sellerStatus === "pending" ? "Your application is under review. Product listing will unlock after approval." : sellerStatus === "loading" ? "Checking your seller approval…" : sellerStatus === "rejected" ? "Your application was not approved. Contact support for next steps." : "Complete and submit your application. Product listing becomes available only after approval."}</p>
              </div>
            </div>

            <form className="form-stack" onSubmit={onboard}>
              <h3>Identity verification</h3>
              <p>Enter your legal details exactly as shown on your Ghana Card. Your details are used for seller verification.</p>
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
                  <input type="tel" placeholder="+233..." value={profile.phone} onChange={(event) => setProfile({ ...profile, phone: event.target.value })} autoComplete="tel" required />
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
                <input type="checkbox" checked={profile.consent} onChange={(event) => setProfile({ ...profile, consent: event.target.checked })} required />
                I consent to Kejetia Market Online Shopping Mall using my identity and contact information for seller verification, and understand that my application will be reviewed before selling is enabled.
              </label>
              <button className="button button-primary" disabled={busy}>
                Submit seller application
              </button>
            </form>
          </section>
        )}

        {sellerStatus === "approved" && (
          <section className="dashboard-card certificate-verification-card">
          <div className="card-heading">
            <Store />
            <div>
              <h2>Get free business verification</h2>
              <p>Add your business registration certificate number to request free verification for your shop. This is optional and does not replace any existing seller application requirements.</p>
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
          <section className="seller-overview-grid" aria-label="Seller overview">
            <article className="seller-overview-card seller-overview-primary">
              <span>Store status</span><strong>Approved</strong><small>Your shop is active on Kejetia Market</small>
            </article>
            <article className="seller-overview-card">
              <span>Products</span><strong>{products.length}</strong><small>Items in your catalogue</small>
            </article>
            <article className="seller-overview-card">
              <span>Orders</span><strong>{sellerOrdersPagination?.totalItems ?? sellerOrders.length}</strong><small>Orders containing your products</small>
            </article>
            <article className="seller-overview-card">
              <span>Stock alerts</span><strong>{products.filter((item) => item.stock <= 20).length}</strong><small>Products at or below your 20-unit alert level</small>
            </article>
            <nav className="seller-quick-links" aria-label="Seller workspace shortcuts">
              <a href="#seller-orders">Orders &amp; fulfilment</a>
              <a href="#seller-add-product">Add product</a>
              <a href="#seller-inventory">Inventory</a>
              <Link href="/seller/payouts">Earnings &amp; payouts</Link>
            </nav>
          </section>
        )}

        {sellerStatus === "approved" && (
          <section className="dashboard-card seller-orders-card" id="seller-orders">
            <div className="card-heading">
              <Store />
              <div>
                <h2>Orders &amp; fulfilment</h2>
                <p>Orders containing your products, with your seller-specific delivery updates.</p>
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
                No seller orders yet. Orders containing your products will appear here after customers place them.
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
          <section className="dashboard-card" id="seller-add-product">
            <div className="card-heading">
              <PackagePlus />
              <div>
                <h2>Add a product</h2>
                <p>Stock and pricing are stored on the server.</p>
              </div>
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
                <input
                  placeholder="Category"
                  value={product.category}
                  onChange={(event) =>
                    setProduct({ ...product, category: event.target.value })
                  }
                  required
                />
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
                <label className="field-label">Optional product discount (%)
                  <input
                    placeholder="e.g. 10 for 10% off"
                    type="number"
                    min="0"
                    max="99.99"
                    step="0.01"
                    value={product.discountPercent}
                    onChange={(event) => setProduct({ ...product, discountPercent: event.target.value })}
                  />
                  <small>Leave at 0 for no discount. The reduced price is calculated automatically and shown at checkout.</small>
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
          </section>
          </div>
        )}

        {sellerStatus === "approved" && (
          <section className="dashboard-card inventory-card" id="seller-inventory">
          <div className="card-heading">
            <Store />
            <div>
              <h2>Your inventory</h2>
              <p>
                Live products associated with your authenticated seller
                account.
              </p>
            </div>
          </div>

          {products.length === 0 ? (
            <div className="loading-card">
              No inventory yet, or seller approval is still pending.
            </div>
          ) : (
            <div className="inventory-table">
              {products.map((item) => (
                <div className="inventory-row" key={item._id}>
                  <span>
                    <b>{item.name}</b>
                    <small>
                      {item.category} · {item.status}
                    </small>
                  </span>
                  <b>GHS {item.price.toFixed(2)}</b>
                  <span>{item.stock} in stock</span>
                </div>
              ))}
            </div>
          )}
          </section>
        )}

        {message && <div className="form-message">{message}</div>}
      </div>
    </main>
  );
}
