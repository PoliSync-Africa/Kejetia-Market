import { ObjectId } from "mongodb";
import { getDatabase } from "@/lib/mongodb";
import { resolveVendorListingDisplay } from "@/lib/vendor-listing-display";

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
  sellerMode?: string;
  sellerName?: string;
  sellerPhone?: string;
  sellerWhatsappPhone?: string;
  sellerRegion?: string;
  sellerTownCity?: string;
  storeName?: string;
  vendorContact?: { phone: string; whatsappPhone: string; storeName: string; sellerName: string; region: string; townCity: string; businessVerified: boolean };
};

export async function getEligiblePublicProduct(slug: string): Promise<PublicProduct | null> {
  if (!/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(slug) || !process.env.MONGODB_URI) return null;

  const db = await getDatabase();
  const product = await db.collection<PublicProduct>("products").findOne(
    { slug, status: "active" },
    { projection: {
      _id: 1, name: 1, slug: 1, description: 1, category: 1, price: 1, currency: 1,
      images: 1, image: 1, brand: 1, stock: 1, sellerId: 1, sellerMode: 1, sellerName: 1,
      sellerPhone: 1, sellerWhatsappPhone: 1, sellerRegion: 1, sellerTownCity: 1, storeName: 1
    } },
  );
  if (!product || !ObjectId.isValid(String(product.sellerId || ""))) return null;

  const sellerId = new ObjectId(String(product.sellerId));
  if (product.sellerMode === "personal" || product.sellerMode === "shop") {
    const [owner, shopProfile] = await Promise.all([
      db.collection("users").findOne({
        _id: sellerId,
        $or: [{ role: "buyer" }, { role: "seller", sellerStatus: { $nin: ["approved", "suspended"] } }],
        disabledAt: null,
        "accountGovernance.status": { $ne: "suspended" }
      }, { projection: { _id: 1, phone: 1 } }),
      db.collection("marketplace_seller_profiles").findOne(
        { userId: sellerId },
        { projection: { storeName: 1, phone: 1, whatsappPhone: 1, region: 1, townCity: 1 } }
      )
    ]);
    if (!owner) return null;
    const storeName = product.sellerMode === "shop"
      ? (typeof product.storeName === "string" && product.storeName.trim() ? product.storeName.trim() : (typeof shopProfile?.storeName === "string" ? shopProfile.storeName.trim() : ""))
      : "";
    const sellerName = storeName || (typeof product.sellerName === "string" && product.sellerName.trim() ? product.sellerName.trim() : "Kejetia member");
    const phone = typeof product.sellerPhone === "string" && product.sellerPhone.trim()
      ? product.sellerPhone.trim()
      : (typeof shopProfile?.phone === "string" && shopProfile.phone.trim() ? shopProfile.phone.trim() : (typeof owner.phone === "string" ? owner.phone.trim() : ""));
    const whatsappPhone = typeof product.sellerWhatsappPhone === "string" && product.sellerWhatsappPhone.trim()
      ? product.sellerWhatsappPhone.trim()
      : (product.sellerMode === "shop" && typeof shopProfile?.whatsappPhone === "string" ? shopProfile.whatsappPhone.trim() : "");
    return {
      ...product,
      seller: sellerName,
      sellerStoreName: storeName,
      sellerBusinessVerified: false,
      vendorContact: { phone, whatsappPhone, storeName, sellerName, region: typeof product.sellerRegion === "string" ? product.sellerRegion : (typeof shopProfile?.region === "string" ? shopProfile.region : ""), townCity: typeof product.sellerTownCity === "string" ? product.sellerTownCity : (typeof shopProfile?.townCity === "string" ? shopProfile.townCity : ""), businessVerified: false }
    };
  }

  const [seller, profile] = await Promise.all([
    db.collection("users").findOne({ _id: sellerId, role: { $in: ["buyer", "seller"] }, sellerStatus: "approved" }, { projection: { _id: 1, displayName: 1, firstName: 1, surname: 1, phone: 1, whatsappPhone: 1, businessVerified: 1 } }),
    db.collection("seller_profiles").findOne(
      { $or: [{ userId: String(product.sellerId) }, { userId: sellerId }], businessType: { $in: ["retail", "wholesale", "suppliers", "manufacturers"] } },
      { projection: { _id: 1, status: 1, vendorSubscription: 1, storeName: 1, publishStoreName: 1, phone: 1, whatsappPhone: 1, whatsappSameAsPhone: 1, region: 1, townCity: 1 } },
    ),
  ]);
  const subscription = profile?.vendorSubscription;
  const periodEnd = subscription?.currentPeriodEndAt instanceof Date ? subscription.currentPeriodEndAt : null;
  const eligibleProfile = Boolean(profile && profile.status === "approved" && periodEnd && periodEnd > new Date() && ["trial", "active"].includes(String(subscription?.status || "")));
  if (!seller || !eligibleProfile || !profile) return null;
  const phone = typeof profile.phone === "string" && profile.phone.trim() ? profile.phone.trim() : (typeof seller.phone === "string" ? seller.phone.trim() : "");
  const whatsappSameAsPhone = profile.whatsappSameAsPhone !== false;
  const whatsappPhone = typeof profile.whatsappPhone === "string" && profile.whatsappPhone.trim() ? profile.whatsappPhone.trim() : (whatsappSameAsPhone ? phone : "");
  const storeName = profile.publishStoreName === true && typeof profile.storeName === "string" ? profile.storeName.trim() : "";
  return {
    ...product,
    seller: storeName || "Kejetia vendor",
    vendorContact: { phone, whatsappPhone, storeName, sellerName: storeName || "Kejetia vendor", region: typeof profile.region === "string" ? profile.region : "", townCity: typeof profile.townCity === "string" ? profile.townCity : "", businessVerified: seller.businessVerified === true },
  };
}
