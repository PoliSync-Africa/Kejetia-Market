import type { Metadata } from "next";
import Image from "next/image";
import Script from "next/script";
import Link from "next/link";
import { notFound } from "next/navigation";
import { cache } from "react";
import { getPublicSiteUrl } from "@/lib/site-url";
import { toPublicProduct } from "@/lib/public-product";
import { getEligiblePublicProduct } from "@/lib/public-product-page";

// Metadata generation and page rendering both need the same eligible product.
// React cache deduplicates the database lookup for the same slug within a render
// without persisting product or seller data across requests.
const getCachedEligiblePublicProduct = cache(getEligiblePublicProduct);

export async function generateMetadata({ params }: { params: Promise<{ slug: string }> }): Promise<Metadata> {
  const { slug } = await params;
  const product = await getCachedEligiblePublicProduct(slug);
  if (!product) return { title: "Product not found", robots: { index: false, follow: false } };

  const title = typeof product.name === "string" && product.name.trim() ? product.name.trim() : "Product";
  const rawDescription = typeof product.description === "string" ? product.description.trim() : "";
  const description = (rawDescription || `Discover ${title} on Kejetia Online Mall and contact the vendor directly.`).slice(0, 160);
  const canonical = new URL(`/product/${encodeURIComponent(product.slug)}`, getPublicSiteUrl()).toString();
  const image = Array.isArray(product.images)
    ? product.images.find((value): value is string => typeof value === "string" && /^https?:\/\//i.test(value))
    : null;
  const fallbackImage = typeof product.image === "string" && /^https?:\/\//i.test(product.image) ? product.image : null;
  const shareImage = image || fallbackImage || new URL("/og-image.png", getPublicSiteUrl()).toString();

  return {
    title,
    description,
    alternates: { canonical },
    openGraph: {
      title,
      description,
      url: canonical,
      type: "website",
      ...(shareImage ? { images: [{ url: shareImage, alt: title }] } : {}),
    },
    twitter: {
      card: "summary_large_image",
      title,
      description,
      ...(shareImage ? { images: [shareImage] } : {}),
    },
  };
}

export default async function ProductDetailPage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const product = await getCachedEligiblePublicProduct(slug);
  if (!product) notFound();

  const publicProduct = toPublicProduct(product);
  const vendorContact = product.vendorContact;
  const vendorPhone = typeof vendorContact?.phone === "string" ? vendorContact.phone : "";
  const vendorWhatsApp = typeof vendorContact?.whatsappPhone === "string" ? vendorContact.whatsappPhone : "";
  const vendorRegion = typeof vendorContact?.region === "string" ? vendorContact.region : "";
  const vendorTownCity = typeof vendorContact?.townCity === "string" ? vendorContact.townCity : "";
  const vendorLocation = [vendorTownCity, vendorRegion].filter(Boolean).join(", ");
  const vendorWhatsAppDigits = vendorWhatsApp.replace(/\D/g, "");
  const title = typeof publicProduct.name === "string" && publicProduct.name.trim() ? publicProduct.name.trim() : "Product";
  const rawDescription = typeof publicProduct.description === "string" ? publicProduct.description.trim() : "";
  const description = rawDescription || `Discover ${title} on Kejetia Online Mall.`;
  const imageList = Array.isArray(publicProduct.images) ? publicProduct.images : [];
  const firstImage = imageList.find((value): value is string => typeof value === "string" && /^https?:\/\//i.test(value))
    || (typeof publicProduct.image === "string" && /^https?:\/\//i.test(publicProduct.image) ? publicProduct.image : null);
  const price = typeof publicProduct.price === "number" && Number.isFinite(publicProduct.price) && publicProduct.price >= 0 ? publicProduct.price : null;
  const canonical = new URL(`/product/${encodeURIComponent(product.slug)}`, getPublicSiteUrl()).toString();
  const brand = typeof publicProduct.brand === "string" && publicProduct.brand.trim() ? publicProduct.brand.trim() : null;
  const breadcrumbStructuredData = {
    "@context": "https://schema.org",
    "@type": "BreadcrumbList",
    itemListElement: [
      { "@type": "ListItem", position: 1, name: "Home", item: getPublicSiteUrl() },
      {
        "@type": "ListItem",
        position: 2,
        name: typeof publicProduct.category === "string" && publicProduct.category.trim() ? publicProduct.category.trim() : "Products",
        item: new URL(`/?category=${encodeURIComponent(String(publicProduct.category || ""))}#products`, getPublicSiteUrl()).toString(),
      },
      { "@type": "ListItem", position: 3, name: title, item: canonical },
    ],
  };
  const structuredData = {
    "@context": "https://schema.org",
    "@type": "Product",
    name: title,
    description: description.slice(0, 5000),
    url: canonical,
    ...(firstImage ? { image: [firstImage] } : {}),
    ...(brand ? { brand: { "@type": "Brand", name: brand } } : {}),
    ...(typeof publicProduct.category === "string" && publicProduct.category.trim() ? { category: publicProduct.category.trim() } : {}),
    ...(price !== null ? {
      offers: {
        "@type": "Offer",
        url: canonical,
        priceCurrency: "GHS",
        price: price.toFixed(2),
        ...(typeof publicProduct.stock === "number" && publicProduct.stock > 0 ? { availability: "https://schema.org/InStock" } : {}),
      },
    } : {}),
  };

  return (
    <main className="container" data-listing-product-id={product._id.toString()} style={{ maxWidth: 1100, margin: "0 auto", padding: "32px 20px 64px" }}>
      <Script id="product-structured-data" type="application/ld+json">
        {JSON.stringify(structuredData).replace(/</g, "\\u003c")}
      </Script>
      <Script id="product-breadcrumb-structured-data" type="application/ld+json">
        {JSON.stringify(breadcrumbStructuredData).replace(/</g, "\\u003c")}
      </Script>
      <nav aria-label="Breadcrumb" style={{ marginBottom: 24, color: "#666" }}>
        <Link href="/">Home</Link> / <Link href={`/?category=${encodeURIComponent(String(publicProduct.category || ""))}#products`}>{String(publicProduct.category || "Products")}</Link> / {title}
      </nav>
      <article style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(min(100%, 320px), 1fr))", gap: 32 }}>
        <div style={{ background: "#f7f7f7", borderRadius: 16, minHeight: 280, display: "grid", placeItems: "center", overflow: "hidden" }}>
          {firstImage ? <Image src={firstImage} alt={title} width={1100} height={1100} unoptimized sizes="(max-width: 640px) 100vw, 50vw" style={{ width: "100%", height: "auto", maxHeight: 560, objectFit: "contain" }} /> : <span>No product image available</span>}
        </div>
        <section>
          <p style={{ color: "#9A430C", fontWeight: 700 }}>{String(publicProduct.category || "Product")}</p>
          <h1 style={{ fontSize: "clamp(1.8rem, 4vw, 2.5rem)", lineHeight: 1.15 }}>{title}</h1>
          {brand && <p>Brand: {brand}</p>}
          {price !== null && <p style={{ fontSize: "1.8rem", fontWeight: 800, margin: "20px 0" }}>GH₵ {price.toLocaleString("en-GH", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</p>}
          <p style={{ whiteSpace: "pre-wrap", lineHeight: 1.7 }}>{description}</p>
          <p style={{ marginTop: 20, color: "#444" }}>{typeof publicProduct.stock === "number" && publicProduct.stock > 0 ? "In stock" : "Availability confirmed by seller"}</p>
          <section aria-label="Contact seller" style={{ marginTop: 24, padding: 20, border: "1px solid #e5e5e5", borderRadius: 12 }}>
            <h2 style={{ fontSize: "1.2rem", margin: "0 0 8px" }}>Contact the seller directly</h2>
            <p style={{ margin: "0 0 16px", color: "#555" }}>Agree on availability, payment and delivery directly with the seller. Kejetia does not collect payment for marketplace purchases.</p>
            {vendorContact?.sellerName ? <p style={{ margin: "0 0 12px" }}>Seller: <strong>{vendorContact.sellerName}</strong></p> : null}
            {vendorLocation ? <p style={{ margin: "0 0 12px", color: "#555" }}>Location: <strong>{vendorLocation}</strong></p> : null}
            <div style={{ display: "flex", flexWrap: "wrap", gap: 10 }}>
              {vendorPhone ? <a href={"tel:" + vendorPhone} data-product-id={product._id.toString()} data-contact-channel="call" style={{ display: "inline-block", background: "#F36F21", color: "#202124", padding: "10px 14px", fontWeight: 700, textDecoration: "none" }}>Call {vendorPhone}</a> : null}
              {vendorWhatsAppDigits ? <a href={"https://wa.me/" + vendorWhatsAppDigits} data-product-id={product._id.toString()} data-contact-channel="whatsapp" target="_blank" rel="noopener noreferrer" style={{ display: "inline-block", border: "1px solid #16834a", color: "#16834a", padding: "10px 14px", fontWeight: 700, textDecoration: "none" }}>WhatsApp seller</a> : null}
              <Link href={"/messages?productId=" + encodeURIComponent(product._id.toString())} data-product-id={product._id.toString()} data-contact-channel="message" style={{ display: "inline-block", border: "1px solid #ddd", color: "#222", padding: "10px 14px", fontWeight: 700, textDecoration: "none" }}>Message seller</Link>
            </div>
            {!vendorPhone && !vendorWhatsAppDigits ? <p role="status" style={{ margin: "12px 0 0", color: "#666" }}>Seller contact details are not available for this listing yet. You can still message the seller.</p> : null}
          </section>
          <Link href="/#products" style={{ display: "inline-block", marginTop: 16, background: "#F36F21", color: "#202124", padding: "12px 20px", borderRadius: 8, fontWeight: 700, textDecoration: "none" }}>Browse more products</Link>
        </section>
      </article>
    </main>
  );
}
