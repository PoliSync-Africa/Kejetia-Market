import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import Script from "next/script";
import { notFound } from "next/navigation";
import { ObjectId } from "mongodb";
import { categories } from "@/data/products";
import { getDatabase } from "@/lib/mongodb";
import { getPublicSiteUrl } from "@/lib/site-url";

const slugify = (value: string) => value.toLowerCase().normalize("NFKD")
  .replace(/[\u0300-\u036f]/g, "")
  .replace(/&/g, "and")
  .replace(/[^a-z0-9]+/g, "-")
  .replace(/^-|-$/g, "");

type Listing = {
  slug: string;
  name: string;
  description?: string;
  category: string;
  price?: number;
  brand?: string;
  image?: string;
  images?: unknown[];
  stock?: number;
};

function findCategory(slug: string) {
  return categories.find((category) => slugify(category.name) === slug);
}

async function getListings(categoryName: string): Promise<Listing[]> {
  if (!process.env.MONGODB_URI) return [];
  try {
    const db = await getDatabase();
    const now = new Date();
    const profiles = (await db.collection("seller_profiles").find(
      { status: "approved", businessType: { $in: ["retail", "wholesale", "suppliers", "manufacturers"] } },
      { projection: { userId: 1, vendorSubscription: 1 } },
    ).toArray()).filter((profile) => {
      const subscription = profile.vendorSubscription;
      const periodEnd = subscription?.currentPeriodEndAt instanceof Date ? subscription.currentPeriodEndAt : null;
      return Boolean(periodEnd && periodEnd > now && ["trial", "active"].includes(String(subscription?.status || "")));
    });
    const ids = [...new Set(profiles.map((profile) => String(profile.userId || "")).filter((id) => /^[a-f0-9]{24}$/i.test(id)))];
    if (!ids.length) return [];
    const sellers = await db.collection("users").find(
      { _id: { $in: ids.map((id) => new ObjectId(id)) }, role: "seller", sellerStatus: "approved" },
      { projection: { _id: 1 } },
    ).toArray();
    const sellerIds = sellers.flatMap((seller) => [String(seller._id), seller._id]);
    if (!sellerIds.length) return [];
    const escapedCategory = categoryName.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    const products = await db.collection("products").find(
      {
        status: "active",
        sellerId: { $in: sellerIds },
        category: { $regex: "^" + escapedCategory + "$", $options: "i" },
        slug: { $type: "string", $ne: "" },
        name: { $type: "string", $ne: "" },
      },
      { projection: { slug: 1, name: 1, description: 1, category: 1, price: 1, brand: 1, image: 1, images: 1, stock: 1 } },
    ).sort({ updatedAt: -1, createdAt: -1 }).limit(48).toArray();
    return products.filter((product) => typeof product.slug === "string" && /^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(product.slug))
      .map((product) => ({
        slug: product.slug as string,
        name: String(product.name).trim(),
        description: typeof product.description === "string" ? product.description : undefined,
        category: typeof product.category === "string" ? product.category : categoryName,
        price: typeof product.price === "number" && Number.isFinite(product.price) && product.price >= 0 ? product.price : undefined,
        brand: typeof product.brand === "string" ? product.brand : undefined,
        image: typeof product.image === "string" && /^https?:\/\//i.test(product.image) ? product.image : undefined,
        images: Array.isArray(product.images) ? product.images : undefined,
        stock: typeof product.stock === "number" ? product.stock : undefined,
      }));
  } catch {
    return [];
  }
}

export async function generateMetadata({ params }: { params: Promise<{ slug: string }> }): Promise<Metadata> {
  const { slug } = await params;
  const category = findCategory(slug);
  if (!category) return { title: "Category not found", robots: { index: false, follow: false } };
  const canonical = new URL("/category/" + slug, getPublicSiteUrl()).toString();
  const listings = await getListings(category.name);
  return {
    title: category.name + " in Ghana",
    description: "Explore current " + category.name.toLowerCase() + " listings from eligible vendors on Kejetia Online Mall in Ghana. Check each listing for current price and availability.",
    alternates: { canonical },
    ...(listings.length ? {} : { robots: { index: false, follow: true } }),
    openGraph: {
      title: category.name + " in Ghana",
      url: canonical,
      description: "Discover current " + category.name.toLowerCase() + " listings on Kejetia Online Mall.",
      type: "website",
      images: [{ url: new URL("/og-image.png", getPublicSiteUrl()).toString(), width: 1200, height: 630, alt: "Kejetia Online Mall — " + category.name + " in Ghana" }],
    },
    twitter: {
      card: "summary_large_image",
      title: category.name + " in Ghana",
      description: "Discover current " + category.name.toLowerCase() + " listings on Kejetia Online Mall.",
      images: [new URL("/og-image.png", getPublicSiteUrl()).toString()],
    },
  };
}

export default async function CategoryPage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const category = findCategory(slug);
  if (!category) notFound();
  const listings = await getListings(category.name);
  const siteUrl = getPublicSiteUrl();
  const canonical = new URL("/category/" + slug, siteUrl).toString();
  const itemListStructuredData = listings.length ? {
    "@context": "https://schema.org",
    "@type": "ItemList",
    name: category.name + " listings in Ghana",
    itemListElement: listings.map((product, index) => ({
      "@type": "ListItem",
      position: index + 1,
      name: product.name,
      url: new URL("/product/" + encodeURIComponent(product.slug), siteUrl).toString(),
    })),
  } : null;
  const breadcrumb = {
    "@context": "https://schema.org",
    "@type": "BreadcrumbList",
    itemListElement: [
      { "@type": "ListItem", position: 1, name: "Home", item: siteUrl },
      { "@type": "ListItem", position: 2, name: category.name, item: canonical },
    ],
  };
  return (
    <main className="container" style={{ maxWidth: 1180, margin: "0 auto", padding: "28px 20px 64px" }}>
      <Script id="category-breadcrumb-structured-data" type="application/ld+json">
        {JSON.stringify(breadcrumb).replace(/</g, "\\u003c")}
      </Script>
      {itemListStructuredData && <Script id="category-item-list-structured-data" type="application/ld+json">
        {JSON.stringify(itemListStructuredData).replace(/</g, "\\u003c")}
      </Script>}
      <nav aria-label="Breadcrumb" style={{ marginBottom: 18 }}><Link href="/">Home</Link> / {category.name}</nav>
      <header style={{ marginBottom: 28 }}>
        <p style={{ color: "#f05a00", fontWeight: 700, marginBottom: 8 }}>KEJETIA ONLINE MALL · GHANA</p>
        <h1 style={{ fontSize: "clamp(2rem, 5vw, 3rem)", lineHeight: 1.1, margin: "0 0 12px" }}>{category.name} in Ghana</h1>
        <p style={{ maxWidth: 760, lineHeight: 1.7 }}>Browse current {category.name.toLowerCase()} listings from eligible marketplace vendors. Product details, prices and availability can change, so confirm them with the vendor before making a purchase.</p>
      </header>
      {listings.length === 0 ? (
        <section aria-live="polite" style={{ padding: 24, border: "1px solid #ddd" }}>
          <h2 style={{ marginTop: 0 }}>No current listings in this category</h2>
          <p>There are no eligible public listings to display in this category right now. Check back later or explore other categories.</p>
          <Link href="/#products" style={{ color: "#f05a00", fontWeight: 700 }}>Browse the marketplace</Link>
        </section>
      ) : (
        <section aria-label={category.name + " listings"} style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(min(100%, 220px), 1fr))", gap: 18 }}>
          {listings.map((product) => {
            const image = product.images?.find((value): value is string => typeof value === "string" && /^https?:\/\//i.test(value)) || product.image;
            return <article key={product.slug} style={{ border: "1px solid #e5e5e5", display: "flex", flexDirection: "column" }}>
              <Link href={"/product/" + encodeURIComponent(product.slug)} style={{ color: "inherit", textDecoration: "none" }}>
                <div style={{ background: "#f7f7f7", aspectRatio: "1 / 1", display: "grid", placeItems: "center", overflow: "hidden" }}>
                  {image ? <Image src={image} alt={product.name} width={480} height={480} unoptimized style={{ width: "100%", height: "100%", objectFit: "contain" }} /> : <span>No image available</span>}
                </div>
                <div style={{ padding: 14 }}>
                  <h2 style={{ fontSize: 16, lineHeight: 1.4, margin: "0 0 8px" }}>{product.name}</h2>
                  {product.brand && <p style={{ margin: "0 0 8px", color: "#666", fontSize: 13 }}>{product.brand}</p>}
                  {product.price !== undefined && <p style={{ margin: 0, fontWeight: 800, fontSize: 18 }}>GH₵ {product.price.toLocaleString("en-GH", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</p>}
                  <p style={{ margin: "10px 0 0", fontSize: 13, lineHeight: 1.5 }}>Contact the vendor to confirm current availability.</p>
                </div>
              </Link>
            </article>;
          })}
        </section>
      )}
    </main>
  );
}
