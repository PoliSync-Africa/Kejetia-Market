import { NextRequest, NextResponse } from "next/server";
import { getDatabase } from "@/lib/mongodb";
import { products as previewProducts } from "@/data/products";

export const dynamic = "force-dynamic";

function escapeRegex(value: string) {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\const fallbackProducts = previewProducts.map((product) => ({");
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
      items: fallbackProducts.filter((product) => !businessType && (!query || product.name.toLowerCase().includes(query.toLowerCase())) && (!category || product.category.toLowerCase() === category.toLowerCase())),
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
    if (businessType) {
      const profiles = await db.collection("seller_profiles").find({ businessType }, { projection: { userId: 1, businessType: 1, storeName: 1 } }).toArray();
      const sellerIds = profiles.map((profile) => String(profile.userId));
      if (!sellerIds.length) return NextResponse.json({ items: [], source: "database", configured: true, demoCount: 0 }, { headers: { "Cache-Control": "no-store" } });
      filter.sellerId = { $in: sellerIds };
      sellerBusinessTypes = new Map(profiles.map((profile) => [String(profile.userId), String(profile.businessType)]));
      sellerStoreNames = new Map(profiles.map((profile) => [String(profile.userId), typeof profile.storeName === "string" ? profile.storeName.trim() : ""]));
    } else {
      const profiles = await db.collection("seller_profiles").find({ businessType: { $in: allowedBusinessTypes } }, { projection: { userId: 1, businessType: 1, storeName: 1 } }).toArray();
      sellerBusinessTypes = new Map(profiles.map((profile) => [String(profile.userId), String(profile.businessType)]));
      sellerStoreNames = new Map(profiles.map((profile) => [String(profile.userId), typeof profile.storeName === "string" ? profile.storeName.trim() : ""]));
    }
    const items = await db.collection("products").find(filter).sort({ featured: -1, createdAt: -1 }).limit(limit).toArray();
    const now = Date.now();
    const enrichedItems = items.map((item) => {
      const listPrice = Math.max(0, Number(item.price) || 0);
      const promotion = item.promotion;
      const promotionActive = promotion?.status === "active" &&
        (!promotion.startsAt || new Date(promotion.startsAt).getTime() <= now) &&
        (!promotion.endsAt || new Date(promotion.endsAt).getTime() >= now) &&
        Number(promotion.discountPrice) > 0 &&
        Number(promotion.discountPrice) < listPrice;
      const sellerDiscountPercent = Number(item.discountPercent || 0);
      const sellerDiscountActive = !promotionActive && Number.isFinite(sellerDiscountPercent) && sellerDiscountPercent > 0 && sellerDiscountPercent < 100;
      const displayPrice = Math.round((promotionActive
        ? Number(promotion.discountPrice)
        : sellerDiscountActive
          ? listPrice * (1 - sellerDiscountPercent / 100)
          : listPrice) * 100) / 100;
      const discountPercent = listPrice > displayPrice ? Math.round((1 - displayPrice / listPrice) * 10000) / 100 : 0;
      return {
        ...item,
        price: displayPrice,
        previousPrice: displayPrice < listPrice ? listPrice : undefined,
        discountPercent,
        sellerBusinessType: sellerBusinessTypes.get(String(item.sellerId)) || "",
        sellerStoreName: sellerStoreNames.get(String(item.sellerId)) || ""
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
