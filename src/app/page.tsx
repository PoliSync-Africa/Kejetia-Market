import { connection } from "next/server";
import { ObjectId } from "mongodb";
import { getDatabase } from "@/lib/mongodb";
import { redirect } from "next/navigation";
import { getCurrentSuperAdmin } from "@/lib/super-admin-auth";
import HomePageClient from "./HomePageClient";

type SeoProductLink = { slug: string; name: string };

async function getHomepageProductLinks(): Promise<SeoProductLink[]> {
  if (!process.env.MONGODB_URI) return [];
  try {
    const db = await getDatabase();
    const allowedBusinessTypes = ["retail", "wholesale", "suppliers", "manufacturers"];
    const now = new Date();
    const profiles = (await db.collection("seller_profiles").find(
      { status: "approved", businessType: { $in: allowedBusinessTypes } },
      { projection: { userId: 1, vendorSubscription: 1 } },
    ).toArray()).filter((profile) => {
      const subscription = profile.vendorSubscription;
      const periodEnd = subscription?.currentPeriodEndAt instanceof Date ? subscription.currentPeriodEndAt : null;
      return Boolean(periodEnd && periodEnd > now && ["trial", "active"].includes(String(subscription?.status || "")));
    });
    const sellerIds = [...new Set(profiles.map((profile) => String(profile.userId || "")).filter((id) => /^[a-f0-9]{24}$/i.test(id)))];
    if (!sellerIds.length) return [];
    const approvedUsers = await db.collection("users").find(
      { _id: { $in: sellerIds.map((id) => new ObjectId(id)) }, role: "seller", sellerStatus: "approved" },
      { projection: { _id: 1 } },
    ).toArray();
    const approvedSellerIds = approvedUsers.map((user) => String(user._id));
    if (!approvedSellerIds.length) return [];
    const products = await db.collection("products").find(
      { status: "active", sellerId: { $in: approvedSellerIds }, slug: { $type: "string", $ne: "" }, name: { $type: "string", $ne: "" } },
      { projection: { slug: 1, name: 1 } },
    ).sort({ createdAt: -1 }).limit(12).toArray();
    const slugPattern = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
    return products.filter((product) => typeof product.slug === "string" && slugPattern.test(product.slug) && typeof product.name === "string" && product.name.trim())
      .map((product) => ({ slug: product.slug as string, name: product.name.trim() }));
  } catch {
    // SEO navigation is supplementary; a database hiccup must never break the storefront.
    return [];
  }
}

// Nonce-based CSP requires request-time rendering so Next.js can attach the
// middleware-generated nonce to its bootstrap scripts in the HTML response.
export const dynamic = "force-dynamic";

export default async function HomePage() {
  await connection();
  // A valid privileged session belongs in the Super Admin workspace, not the storefront.
  if (await getCurrentSuperAdmin()) redirect("/super-admin");
  const seoProductLinks = await getHomepageProductLinks();
  return <HomePageClient seoProductLinks={seoProductLinks} />;
}
