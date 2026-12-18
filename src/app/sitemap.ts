import type { MetadataRoute } from "next";
import { ObjectId } from "mongodb";
import { getDatabase } from "../lib/mongodb";
import { getPublicSiteUrl } from "../lib/site-url";
import { categories } from "../data/products";

const publicRoutes = [
  { path: "/", changeFrequency: "daily", priority: 1 },
  { path: "/products", changeFrequency: "daily", priority: 0.9 },
  { path: "/about", changeFrequency: "monthly", priority: 0.7 },
  { path: "/blog", changeFrequency: "weekly", priority: 0.8 },
  { path: "/blog/safe-online-shopping-in-ghana-checklist", changeFrequency: "monthly", priority: 0.7 },
  { path: "/blog/how-to-compare-mobile-phones-online-in-ghana", changeFrequency: "monthly", priority: 0.7 },
  { path: "/blog/buying-fashion-online-in-ghana", changeFrequency: "monthly", priority: 0.7 },
  { path: "/blog/how-small-businesses-can-sell-online-in-ghana", changeFrequency: "monthly", priority: 0.7 },
  { path: "/blog/questions-to-ask-before-paying-an-online-vendor", changeFrequency: "monthly", priority: 0.7 },
  { path: "/buyer-safety", changeFrequency: "monthly", priority: 0.7 },
  { path: "/contact", changeFrequency: "monthly", priority: 0.6 },
  { path: "/faq", changeFrequency: "monthly", priority: 0.7 },
  { path: "/shopping-in-ghana", changeFrequency: "monthly", priority: 0.8 },
  { path: "/advertise", changeFrequency: "weekly", priority: 0.7 },
  { path: "/advertiser-legal", changeFrequency: "monthly", priority: 0.3 },
  { path: "/cookies", changeFrequency: "yearly", priority: 0.2 },
  { path: "/help", changeFrequency: "monthly", priority: 0.6 },
  { path: "/legal", changeFrequency: "monthly", priority: 0.5 },
  { path: "/legal/returns", changeFrequency: "monthly", priority: 0.4 },
  { path: "/legal/seller-guide", changeFrequency: "monthly", priority: 0.4 },
  { path: "/legal/support-policy", changeFrequency: "monthly", priority: 0.3 },
  { path: "/policies", changeFrequency: "monthly", priority: 0.4 },
  { path: "/privacy", changeFrequency: "yearly", priority: 0.3 },
  { path: "/seller-guide", changeFrequency: "monthly", priority: 0.6 },
  { path: "/seller-policies", changeFrequency: "monthly", priority: 0.5 },
  { path: "/terms", changeFrequency: "yearly", priority: 0.3 },
] satisfies Array<{
  path: string;
  changeFrequency: NonNullable<MetadataRoute.Sitemap[number]["changeFrequency"]>;
  priority: number;
}>;

const PUBLIC_SLUG_PATTERN = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;

const LIVE_LOCATION_REGIONS = [
  { slug: "ahafo-region", value: "Ahafo", name: "Ahafo Region" },
  { slug: "ashanti-region", value: "Ashanti", name: "Ashanti Region" },
  { slug: "bono-region", value: "Bono", name: "Bono Region" },
  { slug: "bono-east-region", value: "Bono East", name: "Bono East Region" },
  { slug: "central-region", value: "Central", name: "Central Region" },
  { slug: "eastern-region", value: "Eastern", name: "Eastern Region" },
  { slug: "greater-accra-region", value: "Greater Accra", name: "Greater Accra Region" },
  { slug: "north-east-region", value: "North East", name: "North East Region" },
  { slug: "northern-region", value: "Northern", name: "Northern Region" },
  { slug: "oti-region", value: "Oti", name: "Oti Region" },
  { slug: "savannah-region", value: "Savannah", name: "Savannah Region" },
  { slug: "upper-east-region", value: "Upper East", name: "Upper East Region" },
  { slug: "upper-west-region", value: "Upper West", name: "Upper West Region" },
  { slug: "volta-region", value: "Volta", name: "Volta Region" },
  { slug: "western-region", value: "Western", name: "Western Region" },
  { slug: "western-north-region", value: "Western North", name: "Western North Region" },
] as const;

async function getPublicProductSlugs(): Promise<Array<{ slug: string; updatedAt?: Date }>> {
  if (!process.env.MONGODB_URI) return [];

  try {
    const db = await getDatabase();
    const hasProductsCollection = await db.listCollections({ name: "products" }, { nameOnly: true }).hasNext();
    if (!hasProductsCollection) {
      console.warn("[seo:sitemap] MongoDB products collection is missing; dynamic product, category and location URLs cannot be generated.");
      return [];
    }
    const now = new Date();
    const profiles = (await db.collection("seller_profiles").find(
      {
        status: "approved",
        businessType: { $in: ["retail", "wholesale", "suppliers", "manufacturers"] },
      },
      { projection: { userId: 1, vendorSubscription: 1 } },
    ).toArray()).filter((profile) => {
      const subscription = profile.vendorSubscription;
      const periodEnd = subscription?.currentPeriodEndAt instanceof Date ? subscription.currentPeriodEndAt : null;
      return Boolean(
        periodEnd &&
        periodEnd > now &&
        ["trial", "active"].includes(String(subscription?.status || "")),
      );
    });
    const sellerIds = [...new Set(profiles.map((profile) => String(profile.userId || "")).filter((id) => /^[a-f0-9]{24}$/i.test(id)))];
    if (!sellerIds.length) return [];

    const objectIds = sellerIds.map((id) => new ObjectId(id));
    const approvedSellers = await db.collection("users").find(
      { _id: { $in: objectIds }, role: "seller", sellerStatus: "approved" },
      { projection: { _id: 1 } },
    ).toArray();
    const approvedIds = approvedSellers.map((seller) => String(seller._id));
    if (!approvedIds.length) return [];

    // Support legacy product records that store sellerId as either a string or MongoDB ObjectId.
    const approvedSellerIds = approvedSellers.flatMap((seller) => [String(seller._id), seller._id]);
    const products = await db.collection("products").find(
      { status: "active", sellerId: { $in: approvedSellerIds }, slug: { $type: "string", $ne: "" } },
      { projection: { slug: 1, updatedAt: 1 } },
    ).toArray();

    return products
      .filter((product) => typeof product.slug === "string" && PUBLIC_SLUG_PATTERN.test(product.slug))
      .map((product) => ({
        slug: product.slug as string,
        ...(product.updatedAt instanceof Date ? { updatedAt: product.updatedAt } : {}),
      }));
  } catch (error) {
    console.error("[seo:sitemap] Failed to query eligible product URLs", error instanceof Error ? error.name : "unknown error");
    // Preserve the static public sitemap if the catalogue database is temporarily unavailable.
    return [];
  }
}

async function getLiveCategorySlugs(): Promise<string[]> {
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
    const liveCategories = await db.collection("products").distinct("category", { status: "active", sellerId: { $in: sellerIds } });
    const normalized = new Set(liveCategories.filter((value): value is string => typeof value === "string").map((value) => value.trim().toLowerCase()));
    const slugify = (value: string) => value.toLowerCase().normalize("NFKD").replace(/[\u0300-\u036f]/g, "").replace(/&/g, "and").replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
    return categories.filter((category) => normalized.has(category.name.trim().toLowerCase())).map((category) => slugify(category.name));
  } catch (error) {
    console.error("[seo:sitemap] Failed to query live category URLs", error instanceof Error ? error.name : "unknown error");
    return [];
  }
}
async function getLiveLocationSlugs(): Promise<string[]> {
  if (!process.env.MONGODB_URI) return [];
  try {
    const db = await getDatabase();
    const now = new Date();
    const profiles = (await db.collection("seller_profiles").find(
      {
        status: "approved",
        businessType: { $in: ["retail", "wholesale", "suppliers", "manufacturers"] },
        $or: [
          { region: { $in: LIVE_LOCATION_REGIONS.flatMap((region) => [region.value, region.name]) } },
          { "shopGps.verifiedRegion": { $in: LIVE_LOCATION_REGIONS.flatMap((region) => [region.value, region.name]) } },
        ],
      },
      { projection: { userId: 1, vendorSubscription: 1, region: 1, shopGps: 1 } },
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
    const activeProductSellerIds = new Set(
      (await db.collection("products").distinct("sellerId", { status: "active", sellerId: { $in: sellerIds } })).map((id) => String(id)),
    );
    const regionSlugs = new Set<string>();
    for (const profile of profiles) {
      const userId = String(profile.userId || "");
      if (!activeProductSellerIds.has(userId)) continue;
      const candidates = [profile.region, profile.shopGps?.verifiedRegion].filter((value): value is string => typeof value === "string");
      for (const candidate of candidates) {
        const region = LIVE_LOCATION_REGIONS.find((item) => item.value === candidate || item.name === candidate);
        if (region) regionSlugs.add(region.slug);
      }
    }
    return [...regionSlugs];
  } catch (error) {
    console.error("[seo:sitemap] Failed to query live location URLs", error instanceof Error ? error.name : "unknown error");
    return [];
  }
}

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const siteUrl = getPublicSiteUrl();
  const staticEntries: MetadataRoute.Sitemap = publicRoutes.map(({ path, changeFrequency, priority }) => ({
    url: new URL(path, siteUrl).toString(),
    changeFrequency,
    priority,
  }));
  const products = await getPublicProductSlugs();
  const liveCategorySlugs = await getLiveCategorySlugs();
  const liveLocationSlugs = await getLiveLocationSlugs();
  const locationEntries: MetadataRoute.Sitemap = liveLocationSlugs.map((slug) => ({
    url: new URL("/location/" + encodeURIComponent(slug), siteUrl).toString(),
    changeFrequency: "daily",
    priority: 0.7,
  }));
  const categoryEntries: MetadataRoute.Sitemap = liveCategorySlugs.map((slug) => ({
    url: new URL("/category/" + encodeURIComponent(slug), siteUrl).toString(),
    changeFrequency: "daily",
    priority: 0.7,
  }));
  const productEntries: MetadataRoute.Sitemap = products.map(({ slug, updatedAt }) => ({
    url: new URL(`/product/${encodeURIComponent(slug)}`, siteUrl).toString(),
    changeFrequency: "weekly",
    priority: 0.6,
    ...(updatedAt ? { lastModified: updatedAt } : {}),
  }));
  return [...staticEntries, ...locationEntries, ...categoryEntries, ...productEntries];
}
