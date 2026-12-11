import { ObjectId } from "mongodb";
import { getDatabase } from "@/lib/mongodb";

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
  sellerId?: string | ObjectId;
};

export async function getEligiblePublicProduct(slug: string): Promise<PublicProduct | null> {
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
      { projection: { _id: 1, status: 1, vendorSubscription: 1 } },
    ),
  ]);
  const subscription = profile?.vendorSubscription;
  const periodEnd = subscription?.currentPeriodEndAt instanceof Date ? subscription.currentPeriodEndAt : null;
  const eligibleProfile = Boolean(
    profile &&
    profile.status === "approved" &&
    periodEnd &&
    periodEnd > new Date() &&
    ["trial", "active"].includes(String(subscription?.status || "")),
  );
  return seller && eligibleProfile ? product : null;
}
