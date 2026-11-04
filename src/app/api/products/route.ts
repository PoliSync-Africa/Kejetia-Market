import { NextRequest, NextResponse } from "next/server";
import { ObjectId } from "mongodb";
import { calculateProductPricing } from "@/lib/product-pricing";
import { getDatabase } from "@/lib/mongodb";
import { products as previewProducts } from "@/data/products";

export const dynamic = "force-dynamic";

function escapeRegex(value: string) {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

const fallbackProducts = previewProducts.map((product) => ({
  _id: product.id,
  name: product.name,
  category: product.category,
  price: product.price,
  previousPrice: product.previousPrice,
  discountPercent: product.previousPrice && product.previousPrice > product.price ? Math.round((1 - product.price / product.previousPrice) * 10000) / 100 : 0,
  rating: product.rating,
  reviews: product.reviews,
  badge: product.badge,
  currency: "GHS",
  image: product.image,
  sellerName: product.seller,
  source: "catalogue-preview"
}));

export async function GET(request: NextRequest) {
  const query = request.nextUrl.searchParams.get("q")?.trim().slice(0, 100) || "";
  const category = request.nextUrl.searchParams.get("category")?.trim().slice(0, 80) || "";
  const requestedBusinessType = request.nextUrl.searchParams.get("businessType")?.trim().toLowerCase() || "";
  const allowedBusinessTypes = ["retail", "wholesale", "suppliers", "manufacturers"];
  const businessType = allowedBusinessTypes.includes(requestedBusinessType) ? requestedBusinessType : "";
  const rawLimit = Number(request.nextUrl.searchParams.get("limit") || 24);
  const limit = Number.isFinite(rawLimit) ? Math.max(1, Math.min(60, Math.floor(rawLimit))) : 24;

  if (!process.env.MONGODB_URI) {
    return NextResponse.json({
      items: fallbackProducts.filter((product) => !businessType && (!query || product.name.toLowerCase().includes(query.toLowerCase())) && (!category || product.category.toLowerCase() === category.toLowerCase())).slice(0, limit),
      source: "preview",
      configured: false,
      message: "Catalogue preview only. Connect MongoDB to enable persistent products."
    }, { headers: { "Cache-Control": "no-store" } });
  }

  try {
    const db = await getDatabase();
    const filter: Record<string, unknown> = { status: "active" };
    if (category) filter.category = category;
    if (query) {
      const safeQuery = escapeRegex(query);
      filter.$or = ["name", "description", "category", "brand", "sku"].map((field) => ({
        [field]: { $regex: safeQuery, $options: "i" }
      }));
    }
    let sellerBusinessTypes = new Map<string, string>();
    let sellerStoreNames = new Map<string, string>();
    let sellerBusinessVerified = new Map<string, boolean>();
    if (businessType) {
      const profiles = await db.collection("seller_profiles").find({ businessType }, { projection: { userId: 1, businessType: 1, storeName: 1, publishStoreName: 1 } }).toArray();
      const sellerIds = profiles.map((profile) => String(profile.userId));
      if (!sellerIds.length) return NextResponse.json({ items: [], source: "database", configured: true, demoCount: 0 }, { headers: { "Cache-Control": "no-store" } });
      filter.sellerId = { $in: sellerIds };
      sellerBusinessTypes = new Map(profiles.map((profile) => [String(profile.userId), String(profile.businessType)]));
      sellerStoreNames = new Map(profiles.map((profile) => [String(profile.userId), profile.publishStoreName === true && typeof profile.storeName === "string" ? profile.storeName.trim() : ""]));
    } else {
      const profiles = await db.collection("seller_profiles").find({ businessType: { $in: allowedBusinessTypes } }, { projection: { userId: 1, businessType: 1, storeName: 1, publishStoreName: 1 } }).toArray();
      sellerBusinessTypes = new Map(profiles.map((profile) => [String(profile.userId), String(profile.businessType)]));
      sellerStoreNames = new Map(profiles.map((profile) => [String(profile.userId), profile.publishStoreName === true && typeof profile.storeName === "string" ? profile.storeName.trim() : ""]));
    }
    const sellerIds = Array.from(new Set([...sellerBusinessTypes.keys()]));
    const validSellerObjectIds = sellerIds.filter((id) => /^[a-f0-9]{24}$/i.test(id)).map((id) => new ObjectId(id));
    if (validSellerObjectIds.length) {
      const verifiedUsers = await db.collection("users").find(
        { _id: { $in: validSellerObjectIds }, role: "seller", sellerStatus: "approved", businessVerified: true },
        { projection: { _id: 1 } },
      ).toArray();
      sellerBusinessVerified = new Map(verifiedUsers.map((user) => [String(user._id), true]));
    }
    const items = await db.collection("products").find(filter).sort({ featured: -1, createdAt: -1 }).limit(limit).toArray();
    const now = Date.now();
    const enrichedItems = items.map((item) => {
      const pricing = calculateProductPricing({ price: item.price, discountPercent: item.discountPercent, promotion: item.promotion }, now);
      const listPrice = pricing.listPrice;
      const displayPrice = pricing.price;
      const discountPercent = pricing.discountPercent;
      const promotionLabels: Record<string, string> = {
        flash_sale: "Flash Sale",
        limited_time_discount: "Limited-Time Discount",
        percentage_off_sale: "Percentage-Off Sale",
        akwasidae: "Akwasidae Promo",
        "bronya_akyedɛ": "Bronya Akyedeɛ Promo",
        otekokooso: "Otekokooso Promo",
        opemsuo: "Opemsuo Promo",
        black_friday: "Black Friday",
        lucky_day_sales: "Lucky Day Sales",
        akwaaba_promo: "Akwaaba Promo",
        new_arrivals: "New Arrivals"
      };
      const promotionLabel = pricing.promotionWindowActive && typeof item.promotion?.type === "string"
        ? promotionLabels[item.promotion.type] || null
        : null;
      return {
        ...item,
        seller: sellerStoreNames.get(String(item.sellerId)) || "",
        sellerName: undefined,
        sellerBusinessType: undefined,
        sellerEmail: undefined,
        sellerPhone: undefined,
        sellerContact: undefined,
        vendorName: undefined,
        vendorEmail: undefined,
        vendorPhone: undefined,
        price: displayPrice,
        previousPrice: displayPrice < listPrice ? listPrice : undefined,
        discountPercent,
        promotionLabel,
        sellerBusinessType: undefined,
        sellerStoreName: sellerStoreNames.get(String(item.sellerId)) || "",
        sellerBusinessVerified: sellerBusinessVerified.get(String(item.sellerId)) === true
      };
    });
    const demoItems = fallbackProducts.filter((product) =>
      !businessType && (!query || product.name.toLowerCase().includes(query.toLowerCase())) &&
      (!category || product.category.toLowerCase() === category.toLowerCase())
    );
    // Keep the shared preview catalogue available for QA even when MongoDB is connected.
    // Preview IDs (p1–p8) intentionally remain local-only and cannot enter real checkout.
    const combined = [...demoItems, ...enrichedItems].slice(0, limit);
    return NextResponse.json({ items: combined, source: items.length ? "database-with-demo" : "preview", configured: true, demoCount: demoItems.length }, { headers: { "Cache-Control": "no-store" } });
  } catch {
    return NextResponse.json({
      items: fallbackProducts.filter((product) => !businessType && (!query || product.name.toLowerCase().includes(query.toLowerCase())) && (!category || product.category.toLowerCase() === category.toLowerCase())).slice(0, limit),
      source: "preview",
      configured: true,
      warning: "Database catalogue unavailable; preview fallback returned."
    }, { headers: { "Cache-Control": "no-store" } });
  }
}
