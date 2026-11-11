import { NextRequest, NextResponse } from "next/server";
import { ObjectId } from "mongodb";
import { calculateProductPricing } from "@/lib/product-pricing";
import { getDatabase } from "@/lib/mongodb";
import { toPublicProduct } from "@/lib/public-product";

export const dynamic = "force-dynamic";

function escapeRegex(value: string) {
  return Array.from(value, (character) => ".^$*+?()[]{}|\\".includes(character) ? `\\${character}` : character).join("");
}

export async function GET(request: NextRequest) {
  const query = request.nextUrl.searchParams.get("q")?.trim().slice(0, 100) || "";
  const category = request.nextUrl.searchParams.get("category")?.trim().slice(0, 80) || "";
  const requestedBusinessType = request.nextUrl.searchParams.get("businessType")?.trim().toLowerCase() || "";
  const allowedBusinessTypes = ["retail", "wholesale", "suppliers", "manufacturers"];
  const businessType = allowedBusinessTypes.includes(requestedBusinessType) ? requestedBusinessType : "";
  const idsParam = request.nextUrl.searchParams.get("ids");
  const rawIds = idsParam === null ? [] : idsParam.split(",").map((value) => value.trim()).filter(Boolean);
  if (idsParam !== null && (!rawIds.length || rawIds.length > 60 || rawIds.some((id) => !ObjectId.isValid(id)))) {
    return NextResponse.json({ error: "Provide up to 60 valid product IDs." }, { status: 400, headers: { "Cache-Control": "no-store" } });
  }
  const requestedIds = [...new Set(rawIds)].map((id) => new ObjectId(id));
  const rawLimit = Number(request.nextUrl.searchParams.get("limit") || 24);
  const limit = Number.isFinite(rawLimit) ? Math.max(1, Math.min(60, Math.floor(rawLimit))) : 24;

  if (!process.env.MONGODB_URI) {
    return NextResponse.json(
      { error: "Catalogue is temporarily unavailable because the database is not configured." },
      { status: 503, headers: { "Cache-Control": "no-store" } },
    );
  }

  try {
    const db = await getDatabase();
    const filter: Record<string, unknown> = { status: "active" };
    if (category) filter.category = category;
    if (requestedIds.length) filter._id = { $in: requestedIds };
    if (query) {
      const safeQuery = escapeRegex(query);
      filter.$or = ["name", "description", "category", "brand", "sku"].map((field) => ({
        [field]: { $regex: safeQuery, $options: "i" }
      }));
    }

    const profiles = await db.collection("seller_profiles").find(
      { businessType: { $in: businessType ? [businessType] : allowedBusinessTypes } },
      { projection: { userId: 1, businessType: 1, storeName: 1, publishStoreName: 1 } },
    ).toArray();
    const sellerProfiles = new Map(profiles.map((profile) => [String(profile.userId), profile]));
    const validSellerObjectIds = Array.from(sellerProfiles.keys())
      .filter((id) => /^[a-f0-9]{24}$/i.test(id))
      .map((id) => new ObjectId(id));

    const approvedUsers = validSellerObjectIds.length
      ? await db.collection("users").find(
          { _id: { $in: validSellerObjectIds }, role: "seller", sellerStatus: "approved" },
          { projection: { _id: 1, businessVerified: 1 } },
        ).toArray()
      : [];
    const approvedSellerIds = approvedUsers.map((user) => String(user._id));

    // Never expose active product records from unapproved, suspended, or profile-less sellers.
    if (!approvedSellerIds.length) {
      return NextResponse.json(
        { items: [], source: "database", configured: true },
        { headers: { "Cache-Control": "no-store" } },
      );
    }
    filter.sellerId = { $in: approvedSellerIds };

    const sellerStoreNames = new Map(profiles.map((profile) => [
      String(profile.userId),
      profile.publishStoreName === true && typeof profile.storeName === "string" ? profile.storeName.trim() : ""
    ]));
    const sellerBusinessVerified = new Map(approvedUsers.map((user) => [
      String(user._id),
      user.businessVerified === true
    ]));

    const items = await db.collection("products").find(filter).sort({ featured: -1, createdAt: -1 }).limit(requestedIds.length ? requestedIds.length : limit).toArray();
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
      const storeName = sellerStoreNames.get(String(item.sellerId)) || "";
      return toPublicProduct(item, {
        seller: storeName,
        price: displayPrice,
        previousPrice: displayPrice < listPrice ? listPrice : undefined,
        discountPercent,
        promotionLabel,
        sellerStoreName: storeName,
        sellerBusinessVerified: sellerBusinessVerified.get(String(item.sellerId)) === true
      });
    });

    return NextResponse.json(
      { items: enrichedItems, source: "database", configured: true },
      { headers: { "Cache-Control": "no-store" } },
    );
  } catch {
    // A configured but unavailable database must not silently masquerade as a healthy preview catalogue.
    return NextResponse.json(
      { error: "Catalogue is temporarily unavailable. Please try again shortly." },
      { status: 503, headers: { "Cache-Control": "no-store" } },
    );
  }
}
