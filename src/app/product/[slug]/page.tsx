import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { ObjectId } from "mongodb";
import { getDatabase } from "@/lib/mongodb";
import { getPublicSiteUrl } from "@/lib/site-url";
import { toPublicProduct } from "@/lib/public-product";

type PublicProduct = Record<string, unknown> & {
  _id: ObjectId;
  name?: string;
  slug: string;
  description?: string;
  category?: string;
  price?: number;
  currency?: string;
  images?: unknown[];
  image?: string;
  brand?: string;
  stock?: number;
};

async function getEligibleProduct(slug: string): Promise<PublicProduct | null> {
  if (!/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(slug) || !process.env.MONGODB_URI) return null;

  const db = await getDatabase();
  const product = await db.collection<PublicProduct>("products").findOne(
    { slug, status: "active" },
    { projection: { _id: 1, name: 1, slug: 1, description: 1, category: 1, price: 1, currency: 1, images: 1, image: 1, brand: 1, stock: 1, sellerId: 1 } },
  );
  if (!product || !ObjectId.isValid(String(product.sellerId || ""))) return null;

  const sellerId = new ObjectId(String(product.sellerId));
  const [seller, profile] = await Promise.all([
    db.collection("users").findOne({ _id: sellerId, role: "seller", sellerStatus: "approved" }, { projection: { _id: 1 } }),
    db.collection("seller_profiles").findOne(
      { $or: [{ userId: String(product.sellerId) }, { userId: sellerId }], businessType: { $in: ["retail", "wholesale", "suppliers", "manufacturers"] } },
      { projection: { _id: 1 } },
    ),
  ]);
  return seller && profile ? product : null;
}

export async function generateMetadata({ params }: { params: Promise<{ slug: string }> }): Promise<Metadata> {
  const { slug } = await params;
  const product = await getEligibleProduct(slug);
  if (!product) return { title: "Product not found | Kejetia Market", robots: { index: false, follow: false } };

  const title = typeof product.name === "string" ? product.name : "Product";
  const description = typeof product.description === "string" ? product.description.slice(0, 160) : `Shop ${title} on Kejetia Market.`;
  const canonical = new URL(`/product/${encodeURIComponent(product.slug)}`, getPublicSiteUrl()).toString();
  return { title: `${title} | Kejetia Market`, description, alternates: { canonical }, openGraph: { title, description, url: canonical, type: "website" } };
}

export default async function ProductDetailPage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const product = await getEligibleProduct(slug);
  if (!product) notFound();

  const publicProduct = toPublicProduct(product);
  const title = typeof publicProduct.name === "string" ? publicProduct.name : "Product";
  const description = typeof publicProduct.description === "string" ? publicProduct.description : "Discover this product on Kejetia Market.";
  const imageList = Array.isArray(publicProduct.images) ? publicProduct.images : [];
  const firstImage = imageList.find((value): value is string => typeof value === "string" && /^https?:\/\//i.test(value))
    || (typeof publicProduct.image === "string" && /^https?:\/\//i.test(publicProduct.image) ? publicProduct.image : null);
  const price = typeof publicProduct.price === "number" && Number.isFinite(publicProduct.price) ? publicProduct.price : null;

  return (
    <main className="container" style={{ maxWidth: 1100, margin: "0 auto", padding: "32px 20px 64px" }}>
      <nav aria-label="Breadcrumb" style={{ marginBottom: 24, color: "#666" }}>
        <a href="/">Home</a> / <a href={`/?category=${encodeURIComponent(String(publicProduct.category || ""))}#products`}>{String(publicProduct.category || "Products")}</a> / {title}
      </nav>
      <article style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(min(100%, 320px), 1fr))", gap: 32 }}>
        <div style={{ background: "#f7f7f7", borderRadius: 16, minHeight: 280, display: "grid", placeItems: "center", overflow: "hidden" }}>
          {firstImage ? <img src={firstImage} alt={title} style={{ width: "100%", maxHeight: 560, objectFit: "contain" }} /> : <span>No product image available</span>}
        </div>
        <section>
          <p style={{ color: "#b84b00", fontWeight: 700 }}>{String(publicProduct.category || "Product")}</p>
          <h1 style={{ fontSize: "clamp(1.8rem, 4vw, 2.5rem)", lineHeight: 1.15 }}>{title}</h1>
          {typeof publicProduct.brand === "string" && publicProduct.brand.trim() && <p>Brand: {publicProduct.brand}</p>}
          {price !== null && <p style={{ fontSize: "1.8rem", fontWeight: 800, margin: "20px 0" }}>GH₵ {price.toLocaleString("en-GH", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</p>}
          <p style={{ whiteSpace: "pre-wrap", lineHeight: 1.7 }}>{description}</p>
          <p style={{ marginTop: 20, color: "#444" }}>{typeof publicProduct.stock === "number" && publicProduct.stock > 0 ? "In stock" : "Availability confirmed by seller"}</p>
          <a href="/#products" style={{ display: "inline-block", marginTop: 16, background: "#ff6a00", color: "#fff", padding: "12px 20px", borderRadius: 8, fontWeight: 700, textDecoration: "none" }}>Continue shopping</a>
        </section>
      </article>
    </main>
  );
}
