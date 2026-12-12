import type { Metadata } from "next";
import Image from "next/image";
import Script from "next/script";
import Link from "next/link";
import { notFound } from "next/navigation";
import { getPublicSiteUrl } from "@/lib/site-url";
import { toPublicProduct } from "@/lib/public-product";
import { getEligiblePublicProduct } from "@/lib/public-product-page";

export async function generateMetadata({ params }: { params: Promise<{ slug: string }> }): Promise<Metadata> {
  const { slug } = await params;
  const product = await getEligiblePublicProduct(slug);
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
  const product = await getEligiblePublicProduct(slug);
  if (!product) notFound();

  const publicProduct = toPublicProduct(product);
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
    <main className="container" style={{ maxWidth: 1100, margin: "0 auto", padding: "32px 20px 64px" }}>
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
          <p style={{ color: "#FF5A00", fontWeight: 700 }}>{String(publicProduct.category || "Product")}</p>
          <h1 style={{ fontSize: "clamp(1.8rem, 4vw, 2.5rem)", lineHeight: 1.15 }}>{title}</h1>
          {brand && <p>Brand: {brand}</p>}
          {price !== null && <p style={{ fontSize: "1.8rem", fontWeight: 800, margin: "20px 0" }}>GH₵ {price.toLocaleString("en-GH", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</p>}
          <p style={{ whiteSpace: "pre-wrap", lineHeight: 1.7 }}>{description}</p>
          <p style={{ marginTop: 20, color: "#444" }}>{typeof publicProduct.stock === "number" && publicProduct.stock > 0 ? "In stock" : "Availability confirmed by seller"}</p>
          <Link href="/#products" style={{ display: "inline-block", marginTop: 16, background: "#FF5A00", color: "#fff", padding: "12px 20px", borderRadius: 8, fontWeight: 700, textDecoration: "none" }}>Continue shopping</Link>
        </section>
      </article>
    </main>
  );
}
