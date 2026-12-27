import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import Script from "next/script";
import { notFound } from "next/navigation";
import { ObjectId } from "mongodb";
import { getDatabase } from "@/lib/mongodb";
import { getPublicSiteUrl } from "@/lib/site-url";

const regions = {
  "ahafo-region": { value: "Ahafo", name: "Ahafo Region" },
  "ashanti-region": { value: "Ashanti", name: "Ashanti Region" },
  "bono-region": { value: "Bono", name: "Bono Region" },
  "bono-east-region": { value: "Bono East", name: "Bono East Region" },
  "central-region": { value: "Central", name: "Central Region" },
  "eastern-region": { value: "Eastern", name: "Eastern Region" },
  "greater-accra-region": { value: "Greater Accra", name: "Greater Accra Region" },
  "north-east-region": { value: "North East", name: "North East Region" },
  "northern-region": { value: "Northern", name: "Northern Region" },
  "oti-region": { value: "Oti", name: "Oti Region" },
  "savannah-region": { value: "Savannah", name: "Savannah Region" },
  "upper-east-region": { value: "Upper East", name: "Upper East Region" },
  "upper-west-region": { value: "Upper West", name: "Upper West Region" },
  "volta-region": { value: "Volta", name: "Volta Region" },
  "western-region": { value: "Western", name: "Western Region" },
  "western-north-region": { value: "Western North", name: "Western North Region" },
} as const;

type RegionSlug = keyof typeof regions;
type Listing = {
  slug: string;
  name: string;
  description?: string;
  category?: string;
  price?: number;
  brand?: string;
  image?: string;
  images?: unknown[];
  stock?: number;
};

function isRegionSlug(value: string): value is RegionSlug {
  return Object.prototype.hasOwnProperty.call(regions, value);
}

async function getListings(regionValue: string, regionName: string): Promise<Listing[]> {
  if (!process.env.MONGODB_URI) return [];
  try {
    const db = await getDatabase();
    const now = new Date();
    const profiles = (await db.collection("seller_profiles").find(
      {
        status: "approved",
        businessType: { $in: ["retail", "wholesale", "suppliers", "manufacturers"] },
        $or: [
          { region: { $in: [regionValue, regionName] } },
          { "shopGps.verifiedRegion": { $in: [regionValue, regionName] } },
        ],
      },
      { projection: { userId: 1, vendorSubscription: 1 } },
    ).toArray()).filter((profile) => {
      const subscription = profile.vendorSubscription;
      const periodEnd = subscription?.currentPeriodEndAt instanceof Date ? subscription.currentPeriodEndAt : null;
      return Boolean(periodEnd && periodEnd > now && ["trial", "active"].includes(String(subscription?.status || "")));
    });
    const ids = [...new Set(profiles.map((profile) => String(profile.userId || "")).filter((id) => /^[a-f0-9]{24}$/i.test(id)))];
    if (!ids.length) return [];
    const sellers = await db.collection("users").find(
      { _id: { $in: ids.map((id) => new ObjectId(id)) }, role: { $in: ["buyer", "seller"] }, sellerStatus: "approved" },
      { projection: { _id: 1 } },
    ).toArray();
    const sellerIds = sellers.flatMap((seller) => [String(seller._id), seller._id]);
    if (!sellerIds.length) return [];
    const products = await db.collection("products").find(
      {
        status: "active",
        sellerId: { $in: sellerIds },
        slug: { $type: "string", $ne: "" },
        name: { $type: "string", $ne: "" },
      },
      { projection: { slug: 1, name: 1, description: 1, category: 1, price: 1, brand: 1, image: 1, images: 1, stock: 1 } },
    ).sort({ updatedAt: -1, createdAt: -1 }).limit(48).toArray();
    return products
      .filter((product) => typeof product.slug === "string" && /^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(product.slug))
      .map((product) => ({
        slug: product.slug as string,
        name: String(product.name).trim(),
        description: typeof product.description === "string" ? product.description : undefined,
        category: typeof product.category === "string" ? product.category : undefined,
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

export async function generateMetadata({ params }: { params: Promise<{ region: string }> }): Promise<Metadata> {
  const { region } = await params;
  if (!isRegionSlug(region)) return { title: "Location not found", robots: { index: false, follow: false } };
  const regionName = regions[region].name;
  const canonical = new URL("/location/" + region, getPublicSiteUrl()).toString();
  const listings = await getListings(regions[region].value, regionName);
  return {
    title: "Products and Vendors in " + regionName,
    description: "Explore current marketplace listings from eligible vendors in " + regionName + ", Ghana, on Kejetia Online Mall.",
    alternates: { canonical },
    ...(listings.length ? {} : { robots: { index: false, follow: true } }),
    openGraph: {
      title: "Products and Vendors in " + regionName,
      description: "Browse current listings from eligible vendors in " + regionName + ", Ghana.",
      url: canonical,
      siteName: "Kejetia Online Mall",
      type: "website",
      images: [{ url: new URL("/og-image.png", getPublicSiteUrl()).toString(), width: 1200, height: 630, alt: "Kejetia Online Mall — products and vendors in " + regionName }],
    },
    twitter: {
      card: "summary_large_image",
      title: "Products and Vendors in " + regionName,
      description: "Browse current listings from eligible vendors in " + regionName + ", Ghana.",
      images: [new URL("/og-image.png", getPublicSiteUrl()).toString()],
    },
  };
}

export default async function LocationPage({ params }: { params: Promise<{ region: string }> }) {
  const { region } = await params;
  if (!isRegionSlug(region)) notFound();
  const regionName = regions[region].name;
  const listings = await getListings(regions[region].value, regionName);
  const siteUrl = getPublicSiteUrl();
  const canonical = new URL("/location/" + region, siteUrl).toString();
  const breadcrumb = {
    "@context": "https://schema.org",
    "@type": "BreadcrumbList",
    itemListElement: [
      { "@type": "ListItem", position: 1, name: "Home", item: siteUrl },
      { "@type": "ListItem", position: 2, name: regionName + ", Ghana", item: canonical },
    ],
  };
  const itemList = listings.length ? {
    "@context": "https://schema.org",
    "@type": "ItemList",
    name: "Marketplace listings in " + regionName + ", Ghana",
    itemListElement: listings.map((product, index) => ({
      "@type": "ListItem",
      position: index + 1,
      name: product.name,
      url: new URL("/product/" + encodeURIComponent(product.slug), siteUrl).toString(),
    })),
  } : null;
  return (
    <main className="container" style={{ maxWidth: 1180, margin: "0 auto", padding: "28px 20px 64px" }}>
      <Script id="location-breadcrumb-structured-data" type="application/ld+json">
        {JSON.stringify(breadcrumb).replace(/</g, "\\u003c")}
      </Script>
      {itemList && <Script id="location-item-list-structured-data" type="application/ld+json">
        {JSON.stringify(itemList).replace(/</g, "\\u003c")}
      </Script>}
      <nav aria-label="Breadcrumb" style={{ marginBottom: 18 }}><Link href="/">Home</Link> / {regionName}, Ghana</nav>
      <header style={{ marginBottom: 28 }}>
        <p style={{ color: "#f05a00", fontWeight: 700, marginBottom: 8 }}>KEJETIA ONLINE MALL · GHANA</p>
        <h1 style={{ fontSize: "clamp(2rem, 5vw, 3rem)", lineHeight: 1.1, margin: "0 0 12px" }}>Products and Vendors in {regionName}</h1>
        <p style={{ maxWidth: 760, lineHeight: 1.7 }}>Browse current listings from eligible vendors in {regionName}, Ghana. Confirm product details, price, availability and delivery directly with each vendor.</p>
      </header>
      {listings.length === 0 ? (
        <section aria-live="polite" style={{ padding: 24, border: "1px solid #ddd" }}>
          <h2 style={{ marginTop: 0 }}>No current listings in this region</h2>
          <p>There are no eligible public listings from vendors in this region right now. Check back later or explore the marketplace.</p>
          <Link href="/#products" style={{ color: "#f05a00", fontWeight: 700 }}>Browse the marketplace</Link>
        </section>
      ) : (
        <section aria-label={"Listings in " + regionName} style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(min(100%, 220px), 1fr))", gap: 18 }}>
          {listings.map((product) => {
            const image = product.images?.find((value): value is string => typeof value === "string" && /^https?:\/\//i.test(value)) || product.image;
            return <article key={product.slug} style={{ border: "1px solid #e5e5e5", display: "flex", flexDirection: "column" }}>
              <Link href={"/product/" + encodeURIComponent(product.slug)} style={{ color: "inherit", textDecoration: "none" }}>
                <div style={{ background: "#f7f7f7", aspectRatio: "1 / 1", display: "grid", placeItems: "center", overflow: "hidden" }}>
                  {image ? <Image src={image} alt={product.name} width={480} height={480} unoptimized style={{ width: "100%", height: "100%", objectFit: "contain" }} /> : <span>No image available</span>}
                </div>
                <div style={{ padding: 14 }}>
                  <h2 style={{ fontSize: 16, lineHeight: 1.4, margin: "0 0 8px" }}>{product.name}</h2>
                  {product.category && <p style={{ margin: "0 0 8px", color: "#666", fontSize: 13 }}>{product.category}</p>}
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
