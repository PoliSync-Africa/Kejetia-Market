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
  sellerLocation?: string;
};

export async function getEligiblePublicProduct(slug: string): Promise<PublicProduct | null> {
  if (!/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(slug) || !process.env.MONGODB_URI) return null;

  const db = await getDatabase();
  const product = await db.collection<PublicProduct>("products").findOne(
    { slug, status: "active" },
    { projection: {
      _id: 1, name: 1, slug: 1, description: 1, category: 1, price: 1, currency: 1,
      images: 1, image: 1, brand: 1, stock: 1, sellerId: 1, sellerMode: 1, sellerName: 1,
      sellerPhone: 1, sellerWhatsappPhone: 1, sellerRegion: 1, sellerTownCity: 1, region: 1, town: 1, storeName: 1
    } },
  );
  if (!product || !ObjectId.isValid(String(product.sellerId || ""))) return null;

  const sellerId = new ObjectId(String(product.sellerId));
  if (product.sellerMode === "personal") {
    const owner = await db.collection("users").findOne({
      _id: sellerId,
      $or: [{ role: "buyer" }, { role: "seller", sellerStatus: { $nin: ["approved", "suspended"] } }],
      sellerStatus: { $ne: "suspended" },
      disabledAt: null,
      "accountGovernance.status": { $ne: "suspended" }
    }, { projection: { _id: 1, phone: 1 } });
    if (!owner) return null;
    const sellerName = typeof product.sellerName === "string" && product.sellerName.trim() ? product.sellerName.trim() : "Kejetia member";
    const phone = typeof product.sellerPhone === "string" && product.sellerPhone.trim() ? product.sellerPhone.trim() : (typeof owner.phone === "string" ? owner.phone.trim() : "");
    const whatsappPhone = typeof product.sellerWhatsappPhone === "string" ? product.sellerWhatsappPhone.trim() : "";
    const region = typeof product.sellerRegion === "string" ? product.sellerRegion : "";
    const townCity = typeof product.sellerTownCity === "string" ? product.sellerTownCity : "";
    return {
      ...product,
      seller: sellerName,
      sellerStoreName: "",
      sellerBusinessVerified: false,
      sellerLocation: [townCity, region].filter(Boolean).join(", "),
      vendorContact: { phone, whatsappPhone, storeName: "", sellerName, region, townCity, businessVerified: false }
    };
  }

  if (product.sellerMode === "shop") {
    const [seller, profile, shopProfile] = await Promise.all([
      db.collection("users").findOne({ _id: sellerId, role: { $in: ["buyer", "seller"] }, sellerStatus: "approved", disabledAt: null, suspendedAt: null, "accountGovernance.status": { $ne: "suspended" } }, { projection: { _id: 1, phone: 1, businessVerified: 1 } }),
      db.collection("seller_profiles").findOne(
        { $or: [{ userId: String(product.sellerId) }, { userId: sellerId }], status: "approved", businessType: { $in: ["retail", "wholesale", "suppliers", "manufacturers"] } },
        { projection: { status: 1, vendorSubscription: 1, storeName: 1, publishStoreName: 1, phone: 1, whatsappPhone: 1, whatsappSameAsPhone: 1, region: 1, townCity: 1 } },
      ),
      db.collection("marketplace_seller_profiles").findOne({ userId: sellerId }, { projection: { storeName: 1, phone: 1, whatsappPhone: 1, region: 1, townCity: 1 } })
    ]);
    const subscription = profile?.vendorSubscription;
    const periodEnd = subscription?.currentPeriodEndAt instanceof Date ? subscription.currentPeriodEndAt : null;
    if (!seller || !profile || !periodEnd || periodEnd <= new Date() || !["trial", "active"].includes(String(subscription?.status || ""))) return null;
    const publicShop = profile.publishStoreName === true && typeof profile.storeName === "string";
    const display = resolveVendorListingDisplay({
      shopName: publicShop ? profile.storeName : (typeof shopProfile?.storeName === "string" ? shopProfile.storeName : ""),
      displayName: product.sellerName,
      shopPhone: profile.phone || shopProfile?.phone,
      personalPhone: product.sellerPhone || seller.phone,
      shopWhatsapp: profile.whatsappSameAsPhone !== false ? (profile.phone || shopProfile?.phone) : (profile.whatsappPhone || shopProfile?.whatsappPhone),
      personalWhatsapp: product.sellerWhatsappPhone || "",
      shopRegion: profile.region || shopProfile?.region,
      shopTown: profile.townCity || shopProfile?.townCity,
      listingRegion: product.sellerRegion || product.region,
      listingTown: product.sellerTownCity || product.town
    });
    const storeName = publicShop ? String(profile.storeName).trim() : "";
    return {
      ...product,
      seller: display.sellerName,
      sellerStoreName: display.sellerName,
      sellerBusinessVerified: seller.businessVerified === true,
      sellerLocation: display.location,
      vendorContact: { phone: display.phone, whatsappPhone: display.whatsappPhone, storeName, sellerName: display.sellerName, region: display.region, townCity: display.town, businessVerified: seller.businessVerified === true }
    };
  }

  const [seller, profile] = await Promise.all([
    db.collection("users").findOne({ _id: sellerId, role: "seller", sellerStatus: "approved" }, { projection: { _id: 1, phone: 1, businessVerified: 1 } }),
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
