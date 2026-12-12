import "server-only";

import { ObjectId } from "mongodb";
import { getDatabase } from "@/lib/mongodb";

export type SeoProductLink = { slug: string; name: string };

/**
 * Return a small set of genuine public product links for crawler discovery.
 * This is intentionally server-only and fails closed if the catalogue cannot
 * be queried. Demo records and sellers without an eligible subscription are
 * not included.
 */
export async function getHomepageProductLinks(): Promise<SeoProductLink[]> {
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

    const sellerIds = [...new Set(
      profiles.map((profile) => String(profile.userId || ""))
        .filter((id) => /^[a-f0-9]{24}$/i.test(id)),
    )];
    if (!sellerIds.length) return [];

    const approvedUsers = await db.collection("users").find(
      { _id: { $in: sellerIds.map((id) => new ObjectId(id)) }, role: "seller", sellerStatus: "approved" },
      { projection: { _id: 1 } },
    ).toArray();
    const approvedSellerIds = approvedUsers.flatMap((user) => [String(user._id), user._id]);
    if (!approvedSellerIds.length) return [];

    const products = await db.collection("products").find(
      {
        status: "active",
        sellerId: { $in: approvedSellerIds },
        slug: { $type: "string", $ne: "" },
        name: { $type: "string", $ne: "" },
      },
      { projection: { slug: 1, name: 1 } },
    ).sort({ createdAt: -1 }).limit(12).toArray();

    const slugPattern = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
    return products
      .filter((product) =>
        typeof product.slug === "string" &&
        slugPattern.test(product.slug) &&
        typeof product.name === "string" &&
        product.name.trim().length > 0,
      )
      .map((product) => ({ slug: product.slug as string, name: (product.name as string).trim() }));
  } catch {
    // SEO navigation is supplementary; a database issue must not break the storefront.
    return [];
  }
}
