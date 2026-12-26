import Link from "next/link";
import Image from "next/image";
import { notFound } from "next/navigation";
import { getDatabase } from "@/lib/mongodb";
import { getPublicSiteUrl } from "@/lib/site-url";
import type { Metadata } from "next";

export const dynamic = "force-dynamic";

type ShopParams = { params: Promise<{ slug: string }> };
type ShopProfile = { userId: unknown; storeName?: string; storeSlug?: string; description?: string; region?: string; townCity?: string };

export async function generateMetadata({ params }: ShopParams): Promise<Metadata> {
  const { slug } = await params;
  if (!/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(slug) || !process.env.MONGODB_URI) return { title: "Shop not found", robots: { index: false, follow: false } };
  const db = await getDatabase();
  const profile = await db.collection<ShopProfile>("marketplace_seller_profiles").findOne({ storeSlug: slug }, { projection: { storeName: 1, description: 1 } });
  if (!profile) return { title: "Shop not found", robots: { index: false, follow: false } };
  const name = typeof profile.storeName === "string" ? profile.storeName : "Kejetia shop";
  return { title: name, description: typeof profile.description === "string" && profile.description.trim() ? profile.description.trim().slice(0, 160) : "Browse listings from this Kejetia shop.", alternates: { canonical: new URL("/shop/" + encodeURIComponent(slug), getPublicSiteUrl()).toString() } };
}

export default async function PublicShopPage({ params }: ShopParams) {
  const { slug } = await params;
  if (!/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(slug) || !process.env.MONGODB_URI) notFound();
  const db = await getDatabase();
  const profile = await db.collection<ShopProfile>("marketplace_seller_profiles").findOne({ storeSlug: slug });
  if (!profile || !profile.userId || typeof profile.storeName !== "string" || !profile.storeName.trim()) notFound();
  const userId = String(profile.userId);
  const owner = await db.collection("users").findOne({
    _id: profile.userId,
    $or: [{ role: "buyer" }, { role: "seller", sellerStatus: { $nin: ["approved", "suspended"] } }],
    sellerStatus: { $ne: "suspended" },
    disabledAt: null,
    suspendedAt: null,
    "accountGovernance.status": { $ne: "suspended" }
  }, { projection: { _id: 1 } });
  if (!owner) notFound();
  const products = await db.collection("products").find(
    { sellerId: userId, sellerMode: "shop", status: "active" },
    { projection: { _id: 1, name: 1, slug: 1, description: 1, price: 1, image: 1, images: 1, category: 1 } }
  ).sort({ createdAt: -1 }).limit(60).toArray();

  return <main className="app-page">
    <div className="app-shell">
      <Link className="back-link" href="/">Kejetia Online Mall</Link>
      <header className="page-title">
        <div><span className="section-kicker">PUBLIC SHOP</span><h1>{profile.storeName}</h1>
          {typeof profile.description === "string" && profile.description.trim() ? <p>{profile.description}</p> : <p>Listings from this Kejetia shop.</p>}
          <p>{[profile.townCity, profile.region].filter(value => typeof value === "string" && value.trim()).join(", ")}</p>
        </div>
      </header>
      <section className="dashboard-card">
        <h2>Available listings</h2>
        {products.length ? <div className="product-grid">{products.map(product => {
          const image = Array.isArray(product.images) ? product.images.find(value => typeof value === "string" && /^https?:\/\//i.test(value)) : null;
          const price = Number(product.price);
          return <article className="loading-card" key={product._id.toString()}>
            {image || (typeof product.image === "string" && /^https?:\/\//i.test(product.image)) ? <Image src={String(image || product.image)} alt="" width={720} height={540} unoptimized loading="lazy" style={{ width: "100%", aspectRatio: "4/3", objectFit: "cover", borderRadius: 8 }} /> : null}
            <small>{typeof product.category === "string" ? product.category : "Marketplace listing"}</small>
            <h3>{String(product.name || "Listing")}</h3>
            <p>{Number.isFinite(price) ? new Intl.NumberFormat("en-GH", { style: "currency", currency: "GHS" }).format(price) : "Contact for price"}</p>
            <Link className="button button-soft" href={"/product/" + String(product.slug)}>View listing</Link>
          </article>;
        })}</div> : <p className="muted">This shop has no approved public listings yet.</p>}
      </section>
    </div>
  </main>;
}
