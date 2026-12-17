import { NextRequest, NextResponse } from "next/server";
import { ObjectId } from "mongodb";
import { calculateProductPricing } from "@/lib/product-pricing";
import { getDatabase } from "@/lib/mongodb";
import { toPublicProduct } from "@/lib/public-product";
import { FEATURED_SEASONAL_PROMOTIONS, resolveActiveFeaturedPromotionKey, isProductPromotionAllowedByCalendar } from "@/lib/featured-promotion-calendar";

export const dynamic = "force-dynamic";

function escapeRegex(value: string) {
  return Array.from(value, (character) => ".^$*+?()[]{}|\\".includes(character) ? `\\${character}` : character).join("");
}

const MAX_CATALOGUE_OFFSET = 10_000;
const MAX_CATALOGUE_PRICE = 1_000_000_000;

// These examples are visual-only: never written to MongoDB and only returned
// for unfiltered catalogue pages when no eligible real listings exist.
// Each sample fills the same public fields a real listing uses (category,
// pricing, discount, stock, options, condition, warranty and delivery notes)
// so the storefront can be reviewed exactly as it renders with live listings.
type DemoCatalogueTemplate = {
  name: string; category: string; price: number; previousPrice: number; stock: number; featured: boolean;
  image: string; brand: string; sizes: string[]; colors: string[]; warranty: string; shippingInfo: string; details: string;
};
const DEMO_CATALOGUE_TEMPLATES: DemoCatalogueTemplate[] = [
  { name: "Android Smartphone 128GB", category: "Phones & tablets", price: 1899, previousPrice: 2110, stock: 12, featured: true, image: "https://images.unsplash.com/photo-1511707171634-5f897ff02aa9?auto=format&fit=crop&w=900&q=80", brand: "Sample Electronics", sizes: [], colors: ["Black", "Blue"], warranty: "Demo: 12-month vendor warranty", shippingInfo: "Demo: delivery arranged with the vendor", details: "6.5-inch display, dual SIM and 128GB storage." },
  { name: "Wireless Headphones", category: "Electronics", price: 450, previousPrice: 0, stock: 20, featured: true, image: "https://images.unsplash.com/photo-1505740420928-5e560c06d30e?auto=format&fit=crop&w=900&q=80", brand: "Sample Audio", sizes: [], colors: ["Black"], warranty: "Demo: 6-month vendor warranty", shippingInfo: "Demo: pickup or delivery in Kumasi", details: "Over-ear, Bluetooth, up to 20 hours of playback." },
  { name: "Everyday Handbag", category: "Fashion", price: 238, previousPrice: 280, stock: 8, featured: false, image: "https://images.unsplash.com/photo-1584917865442-de89df76afd3?auto=format&fit=crop&w=900&q=80", brand: "Sample Fashion", sizes: [], colors: ["Red", "Black", "Tan"], warranty: "", shippingInfo: "Demo: delivery arranged with the vendor", details: "Structured handbag with a top handle and inner pocket." },
  { name: "Kitchen Blender Set", category: "Appliances", price: 620, previousPrice: 0, stock: 5, featured: false, image: "https://images.unsplash.com/photo-1570222094114-d054a817e56b?auto=format&fit=crop&w=900&q=80", brand: "Sample Home", sizes: [], colors: [], warranty: "Demo: 12-month vendor warranty", shippingInfo: "Demo: delivery within Greater Kumasi", details: "1.5L jar, grinder cup and three speed settings." },
  { name: "Three-Seater Sofa", category: "Furniture", price: 3400, previousPrice: 0, stock: 2, featured: true, image: "https://images.unsplash.com/photo-1555041469-a586c61ea9bc?auto=format&fit=crop&w=900&q=80", brand: "Sample Living", sizes: [], colors: ["Green", "Grey"], warranty: "", shippingInfo: "Demo: delivery fee confirmed by the vendor", details: "Velvet three-seater with solid wooden legs." },
  { name: "14-inch Laptop Computer", category: "Computing", price: 4680, previousPrice: 5200, stock: 6, featured: true, image: "https://images.unsplash.com/photo-1496181133206-80ce9b88a853?auto=format&fit=crop&w=900&q=80", brand: "Sample Tech", sizes: [], colors: ["Silver"], warranty: "Demo: 12-month vendor warranty", shippingInfo: "Demo: nationwide delivery available", details: "8GB memory, 256GB SSD and a full-size keyboard." },
  { name: "Women's Occasion Dress", category: "Fashion", price: 320, previousPrice: 0, stock: 10, featured: false, image: "https://images.unsplash.com/photo-1595777457583-95e059d581b8?auto=format&fit=crop&w=900&q=80", brand: "Sample Style", sizes: ["S", "M", "L", "XL"], colors: ["Red"], warranty: "", shippingInfo: "Demo: delivery arranged with the vendor", details: "Flowing maxi dress for weddings and events." },
  { name: "Home Decor Desk Lamp", category: "Home & living", price: 210, previousPrice: 0, stock: 0, featured: false, image: "https://images.unsplash.com/photo-1507473885765-e6ed057f782c?auto=format&fit=crop&w=900&q=80", brand: "Sample Home", sizes: [], colors: ["Charcoal"], warranty: "", shippingInfo: "Demo: pickup in Kumasi", details: "Adjustable metal lamp for desks and bedsides." },
  { name: "Running Sneakers", category: "Shoes & accessories", price: 331.5, previousPrice: 390, stock: 15, featured: false, image: "https://images.unsplash.com/photo-1542291026-7eec264c27ff?auto=format&fit=crop&w=900&q=80", brand: "Sample Active", sizes: ["40", "41", "42", "43", "44"], colors: ["Red"], warranty: "", shippingInfo: "Demo: delivery arranged with the vendor", details: "Lightweight knit upper with a cushioned sole." },
  { name: "Skincare Essentials Set", category: "Beauty", price: 195, previousPrice: 0, stock: 25, featured: false, image: "https://images.unsplash.com/photo-1556228578-0d85b1a4d571?auto=format&fit=crop&w=900&q=80", brand: "Sample Care", sizes: [], colors: [], warranty: "", shippingInfo: "Demo: nationwide delivery available", details: "Cleanser, toner and moisturiser for daily care." }
];

// Ten curated, explicitly labelled visual samples; never persisted to MongoDB.
// They demonstrate the PRD's product, category, pricing, description and store fields
// while clearly identifying that no real vendor or contact details are attached.
const DEMO_CATALOGUE_PRODUCTS = Array.from({ length: 10 }, (_, index) => {
  const template = DEMO_CATALOGUE_TEMPLATES[index % DEMO_CATALOGUE_TEMPLATES.length];
  const sampleNumber = index + 1;
  return {
    _id: `d${String(sampleNumber).padStart(23, "0")}`,
    name: `DEMO — ${template.name}`,
    category: template.category,
    price: template.price,
    ...(template.previousPrice > template.price ? { previousPrice: template.previousPrice } : {}),
    description: `Demo listing. ${template.details} Not a real product for sale.`,
    images: [template.image],
    brand: template.brand,
    sizes: template.sizes,
    colors: template.colors,
    warranty: template.warranty,
    shippingInfo: template.shippingInfo,
    rating: 0,
    reviews: 0,
    stock: template.stock,
    featured: template.featured,
    seller: "Demo only",
    sellerName: "Demo only",
    sellerStoreName: "Kejetia Demo Store",
    sellerBusinessVerified: false,
    condition: "New",
    badge: "Demo"
  };
});

function demoCatalogueResponse(limit: number, offset: number) {
  const items = DEMO_CATALOGUE_PRODUCTS.slice(offset, offset + limit);
  const nextOffset = offset + items.length;
  const hasMore = nextOffset < DEMO_CATALOGUE_PRODUCTS.length;
  return NextResponse.json({
    items,
    brands: [],
    source: "demo",
    isDemo: true,
    configured: true,
    pagination: { offset, limit, hasMore, nextOffset: hasMore ? nextOffset : null, total: DEMO_CATALOGUE_PRODUCTS.length }
  }, { headers: { "Cache-Control": "no-store" } });
}

export async function GET(request: NextRequest) {
  const query = request.nextUrl.searchParams.get("q")?.trim().slice(0, 100) || "";
  const category = request.nextUrl.searchParams.get("category")?.trim().slice(0, 80) || "";
  const requestedBusinessType = request.nextUrl.searchParams.get("businessType")?.trim().toLowerCase() || "";
  const allowedBusinessTypes = ["retail", "wholesale", "suppliers", "manufacturers"];
  const businessType = allowedBusinessTypes.includes(requestedBusinessType) ? requestedBusinessType : "";
  const brand = request.nextUrl.searchParams.get("brand")?.trim().slice(0, 80) || "";
  const rawMinPrice = request.nextUrl.searchParams.get("minPrice");
  const rawMaxPrice = request.nextUrl.searchParams.get("maxPrice");
  const minPrice = rawMinPrice === null || rawMinPrice.trim() === "" ? null : Number(rawMinPrice);
  const maxPrice = rawMaxPrice === null || rawMaxPrice.trim() === "" ? null : Number(rawMaxPrice);
  if (minPrice !== null && (!Number.isFinite(minPrice) || minPrice < 0 || minPrice > MAX_CATALOGUE_PRICE)) {
    return NextResponse.json({ error: "Minimum price must be between 0 and 1,000,000,000 GHS." }, { status: 400, headers: { "Cache-Control": "no-store" } });
  }
  if (maxPrice !== null && (!Number.isFinite(maxPrice) || maxPrice < 0 || maxPrice > MAX_CATALOGUE_PRICE)) {
    return NextResponse.json({ error: "Maximum price must be between 0 and 1,000,000,000 GHS." }, { status: 400, headers: { "Cache-Control": "no-store" } });
  }
  if (minPrice !== null && maxPrice !== null && minPrice > maxPrice) {
    return NextResponse.json({ error: "Minimum price cannot exceed maximum price." }, { status: 400, headers: { "Cache-Control": "no-store" } });
  }
  const rawMinRating = request.nextUrl.searchParams.get("minRating");
  const minRating = rawMinRating === null || rawMinRating.trim() === "" ? null : Number(rawMinRating);
  if (minRating !== null && (!Number.isFinite(minRating) || minRating < 0 || minRating > 5)) {
    return NextResponse.json({ error: "Minimum rating must be between 0 and 5." }, { status: 400, headers: { "Cache-Control": "no-store" } });
  }
  const stockStatus = request.nextUrl.searchParams.get("stockStatus")?.trim() || "";
  if (stockStatus && !["in-stock", "sold-out"].includes(stockStatus)) {
    return NextResponse.json({ error: "Availability filter is invalid." }, { status: 400, headers: { "Cache-Control": "no-store" } });
  }
  const rawDealsOnly = request.nextUrl.searchParams.get("dealsOnly");
  if (rawDealsOnly !== null && rawDealsOnly !== "true" && rawDealsOnly !== "false") {
    return NextResponse.json({ error: "Discount filter is invalid." }, { status: 400, headers: { "Cache-Control": "no-store" } });
  }
  const dealsOnly = rawDealsOnly === "true";
  const spotlight = request.nextUrl.searchParams.get("spotlight")?.trim() || "";
  const allowedSpotlights = [
    "top-rated", "new-arrivals", "best-deals", "popular-picks",
    "black-friday", "akwaaba", "christmas", "eid", "akwasidae",
    "lucky-day-sales", "bronya-akyedee", "otekokooso", "opemsuo",
    "flash-sale", "limited-time", "percentage-off"
  ];
  if (spotlight && !allowedSpotlights.includes(spotlight)) {
    return NextResponse.json({ error: "Featured collection is invalid." }, { status: 400, headers: { "Cache-Control": "no-store" } });
  }
  const requestedSort = request.nextUrl.searchParams.get("sort")?.trim() || "featured";
  const allowedSorts = ["featured", "rating", "price-low", "price-high"];
  if (!allowedSorts.includes(requestedSort)) {
    return NextResponse.json({ error: "Product sort order is invalid." }, { status: 400, headers: { "Cache-Control": "no-store" } });
  }
  const rawLimit = Number(request.nextUrl.searchParams.get("limit") || 24);
  const limit = Number.isFinite(rawLimit) ? Math.max(1, Math.min(60, Math.floor(rawLimit))) : 24;
  const rawOffset = Number(request.nextUrl.searchParams.get("offset") || 0);
  // Bound offsets to discourage expensive scans while allowing normal catalogue browsing.
  const offset = Number.isFinite(rawOffset) ? Math.max(0, Math.min(MAX_CATALOGUE_OFFSET, Math.floor(rawOffset))) : 0;
  const canUseDemoCatalogue = !query && !category && !businessType && !brand &&
    minPrice === null && maxPrice === null && minRating === null && !stockStatus && !dealsOnly && !spotlight;


  if (!process.env.MONGODB_URI) {
    return NextResponse.json(
      { error: "Catalogue is temporarily unavailable because the database is not configured." },
      { status: 503, headers: { "Cache-Control": "no-store" } },
    );
  }

  try {
    const db = await getDatabase();
    const calendarSettings = await db.collection<{ _id: string; schedule?: unknown; updatedAt?: Date; updatedBy?: unknown; defaultLowStockThreshold?: number }>("platform_settings").findOne({ _id: "featured_promotion_calendar" }, { projection: { schedule: 1 } });
    const activeSeasonalKey = resolveActiveFeaturedPromotionKey(calendarSettings?.schedule, new Date());
    const baseFilter: Record<string, unknown> = { status: "active" };
    if (category) baseFilter.category = { $regex: new RegExp("^" + escapeRegex(category) + "$", "i") };
    if (query) {
      const safeQuery = escapeRegex(query);
      baseFilter.$or = ["name", "description", "category", "brand"].map((field) => ({
        [field]: { $regex: safeQuery, $options: "i" }
      }));
    }

    // Filter subscription eligibility in MongoDB instead of loading every approved
    // seller profile and discarding expired/inactive subscriptions in application
    // memory on each public catalogue request.
    const catalogueNow = new Date();
    const profiles = await db.collection("seller_profiles").find(
      {
        status: "approved",
        businessType: { $in: businessType ? [businessType] : allowedBusinessTypes },
        "vendorSubscription.currentPeriodEndAt": { $gt: catalogueNow },
        "vendorSubscription.status": { $in: ["trial", "active"] },
      },
      { projection: { userId: 1, businessType: 1, storeName: 1, publishStoreName: 1, vendorSubscription: 1, phone: 1, whatsappPhone: 1, whatsappSameAsPhone: 1 } },
    ).toArray();
    if (query) {
      const normalizedQuery = query.toLocaleLowerCase();
      const matchingPublicStoreIds = profiles
        .filter((profile) => profile.publishStoreName === true &&
          typeof profile.storeName === "string" &&
          profile.storeName.toLocaleLowerCase().includes(normalizedQuery))
        .map((profile) => String(profile.userId));
      if (matchingPublicStoreIds.length) {
        const existingProductSearch = Array.isArray(baseFilter.$or) ? baseFilter.$or as Record<string, unknown>[] : [];
        baseFilter.$or = [...existingProductSearch, { sellerId: { $in: matchingPublicStoreIds } }];
      }
    }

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
      if (canUseDemoCatalogue) return demoCatalogueResponse(limit, offset);
      return NextResponse.json(
        {
          items: [],
          brands: [],
          source: "database",
          configured: true,
          pagination: { offset, limit, hasMore: false, nextOffset: null, total: 0 }
        },
        { headers: { "Cache-Control": "no-store" } },
      );
    }
    baseFilter.sellerId = { $in: approvedSellerIds };

    const sellerStoreNames = new Map(profiles.map((profile) => [
      String(profile.userId),
      profile.publishStoreName === true && typeof profile.storeName === "string" ? profile.storeName.trim() : ""
    ]));
    const sellerBusinessVerified = new Map(approvedUsers.map((user) => [
      String(user._id),
      user.businessVerified === true
    ]));

    // Evaluate effective promotion pricing before filtering, sorting, counting, or
    // pagination. This keeps price/deal filters consistent with displayed prices.
    const nowMs = Date.now();
    const now = new Date(nowMs);
    const advancedConditions: Record<string, unknown>[] = [];
    if (brand) {
      advancedConditions.push({ brand: { $regex: `^${escapeRegex(brand)}$`, $options: "i" } });
    }
    if (minPrice !== null || maxPrice !== null) {
      const priceRange: Record<string, number> = {};
      if (minPrice !== null) priceRange.$gte = minPrice;
      if (maxPrice !== null) priceRange.$lte = maxPrice;
      advancedConditions.push({ __effectivePrice: priceRange });
    }
    if (minRating !== null) advancedConditions.push({ rating: { $gte: minRating } });
    if (stockStatus === "in-stock") {
      advancedConditions.push({
        $expr: { $and: [{ $isNumber: "$stock" }, { $gt: ["$stock", 0] }] }
      });
    } else if (stockStatus === "sold-out") {
      advancedConditions.push({
        $expr: { $and: [{ $isNumber: "$stock" }, { $lt: ["$stock", 1] }] }
      });
    }

    const sortStage: Record<string, 1 | -1> = spotlight === "top-rated"
      ? { rating: -1, reviews: -1, createdAt: -1, _id: 1 }
      : spotlight === "popular-picks"
        ? { reviews: -1, rating: -1, createdAt: -1, _id: 1 }
        : spotlight === "new-arrivals"
          ? { createdAt: -1, _id: 1 }
          : spotlight === "best-deals"
            ? { __discountPercent: -1, createdAt: -1, _id: 1 }
            : requestedSort === "price-low"
              ? { __effectivePrice: 1, _id: 1 }
              : requestedSort === "price-high"
                ? { __effectivePrice: -1, _id: 1 }
                : requestedSort === "rating"
                  ? { rating: -1, createdAt: -1, _id: 1 }
                  : { featured: -1, createdAt: -1, _id: 1 };

    const pipeline: Record<string, unknown>[] = [
      { $match: baseFilter },
      {
        $addFields: {
          __listPrice: {
            $round: [{
              $max: [0, { $convert: { input: "$price", to: "double", onError: 0, onNull: 0 } }]
            }, 2]
          },
          __promotionStart: { $convert: { input: "$promotion.startsAt", to: "date", onError: null, onNull: null } },
          __promotionEnd: { $convert: { input: "$promotion.endsAt", to: "date", onError: null, onNull: null } },
          __promotionDiscountPrice: { $convert: { input: "$promotion.discountPrice", to: "double", onError: 0, onNull: 0 } },
          __sellerDiscountPercent: { $convert: { input: { $ifNull: ["$discountPercent", 0] }, to: "double", onError: 0, onNull: 0 } }
        }
      },
      {
        $addFields: {
          __promotionWindowActive: {
            $and: [
              { $eq: ["$promotion.status", "active"] },
              { $ne: ["$__promotionStart", null] },
              { $lte: ["$__promotionStart", now] },
              { $ne: ["$__promotionEnd", null] },
              { $gt: ["$__promotionEnd", now] }
            ]
          }
        }
      },
      {
        $addFields: {
          __promotionActive: {
            $and: [
              "$__promotionWindowActive",
              {
                $or: [
                  { $not: [{ $in: ["$promotion.type", FEATURED_SEASONAL_PROMOTIONS.flatMap((item) => [...item.types])] }] },
                  { $in: ["$promotion.type", (FEATURED_SEASONAL_PROMOTIONS.find((item) => item.key === activeSeasonalKey)?.types || []).slice()] }
                ]
              },
              { $gt: ["$__promotionDiscountPrice", 0] },
              { $lt: ["$__promotionDiscountPrice", "$__listPrice"] }
            ]
          },
          __sellerDiscountActive: {
            $and: [
              { $eq: [{ $ifNull: ["$promotion", null] }, null] },
              { $gt: ["$__sellerDiscountPercent", 0] },
              { $lt: ["$__sellerDiscountPercent", 100] }
            ]
          }
        }
      },
      {
        $addFields: {
          __effectivePrice: {
            $round: [{
              $cond: [
                "$__promotionActive",
                "$__promotionDiscountPrice",
                {
                  $cond: [
                    "$__sellerDiscountActive",
                    { $multiply: ["$__listPrice", { $subtract: [1, { $divide: ["$__sellerDiscountPercent", 100] }] }] },
                    "$__listPrice"
                  ]
                }
              ]
            }, 2]
          }
        }
      }
    ];
    // Compute the discount flag in a separate stage, since MongoDB expressions in
    // one $addFields stage cannot refer to another field created in that stage.
    pipeline.push({
      $addFields: {
        __hasDiscount: { $lt: ["$__effectivePrice", "$__listPrice"] },
        __discountPercent: {
          $cond: [
            { $gt: ["$__listPrice", 0] },
            { $multiply: [{ $divide: [{ $subtract: ["$__listPrice", "$__effectivePrice"] }, "$__listPrice"] }, 100] },
            0
          ]
        }
      }
    });
    if (spotlight) {
      const seasonalTypes: Record<string, string[]> = {
        "black-friday": ["black_friday"],
        akwaaba: ["akwaaba_promo"],
        christmas: ["christmas"],
        eid: ["eid", "ramadan"],
        akwasidae: ["akwasidae"],
        "lucky-day-sales": ["lucky_day_sales"],
        "bronya-akyedee": ["bronya_akyedɛ"],
        otekokooso: ["otekokooso"],
        opemsuo: ["opemsuo"],
        "flash-sale": ["flash_sale"],
        "limited-time": ["limited_time_discount"],
        "percentage-off": ["percentage_off_sale"]
      };
      if (spotlight === "top-rated") {
        advancedConditions.push({ rating: { $gte: 4 }, reviews: { $gte: 3 } });
      } else if (spotlight === "popular-picks") {
        advancedConditions.push({ reviews: { $gt: 0 } });
      } else if (spotlight === "new-arrivals") {
        advancedConditions.push({ createdAt: { $gte: new Date(nowMs - 30 * 24 * 60 * 60 * 1000), $lte: now } });
      } else if (spotlight === "best-deals") {
        advancedConditions.push({ __hasDiscount: true });
      } else {
        const types = seasonalTypes[spotlight];
        if (types) advancedConditions.push({ __promotionActive: true, "promotion.type": { $in: types } });
      }
    }
    if (dealsOnly) pipeline.push({ $match: { __hasDiscount: true } });
    if (advancedConditions.length) pipeline.push({ $match: { $and: advancedConditions } });
    pipeline.push({
      $facet: {
        items: [{ $sort: sortStage }, { $skip: offset }, { $limit: limit + 1 }],
        total: [{ $count: "total" }]
      }
    });

    const [aggregationRows, brandRows] = await Promise.all([
      db.collection("products").aggregate(pipeline, { allowDiskUse: true }).toArray(),
      offset === 0
        ? db.collection("products").aggregate([
            { $match: baseFilter },
            { $match: { brand: { $type: "string", $ne: "" } } },
            { $project: { _id: 0, brand: { $trim: { input: "$brand" } } } },
            { $match: { brand: { $ne: "" } } },
            { $group: { _id: "$brand" } },
            { $sort: { _id: 1 } },
            { $limit: 250 }
          ]).toArray()
        : Promise.resolve([])
    ]);

    const aggregation = aggregationRows[0] as {
      items?: unknown;
      total?: Array<{ total?: number }>;
    } | undefined;
    const pageItems = Array.isArray(aggregation?.items)
      ? aggregation.items as Record<string, unknown>[]
      : [];
    const hasMore = pageItems.length > limit && offset + limit < MAX_CATALOGUE_OFFSET;
    const items = pageItems.slice(0, limit);
    const nextOffset = offset + items.length;
    const total = Number(aggregation?.total?.[0]?.total || 0);
    if (total === 0 && canUseDemoCatalogue) return demoCatalogueResponse(limit, offset);
    const brands = brandRows
      .map((brandResult) => String(brandResult._id || "").trim())
      .filter((value) => value.length > 0);
    const enrichedItems = items.map((item) => {
      // A MongoDB record is intentionally treated as untrusted input here.
      // Project only the supported promotion fields before pricing so malformed
      // legacy records cannot leak arbitrary fields into the public response.
      const rawPromotion = item.promotion && typeof item.promotion === "object" && !Array.isArray(item.promotion)
        ? item.promotion as Record<string, unknown>
        : null;
      const promotionAllowed = isProductPromotionAllowedByCalendar(rawPromotion?.type, activeSeasonalKey);
      const promotion = rawPromotion && promotionAllowed ? {
        type: rawPromotion.type,
        status: rawPromotion.status,
        startsAt: rawPromotion.startsAt,
        endsAt: rawPromotion.endsAt,
        discountPrice: rawPromotion.discountPrice,
        label: rawPromotion.label
      } : null;
      const pricing = calculateProductPricing({ price: item.price, discountPercent: item.discountPercent, promotion }, nowMs);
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
        christmas: "Christmas Offers",
        eid: "Happy Eid",
        ramadan: "Ramadan Offers",
        new_arrivals: "New Arrivals"
      };
      const promotionType = rawPromotion?.type;
      const promotionLabel = pricing.promotionWindowActive && typeof promotionType === "string"
        ? promotionLabels[promotionType] || null
        : null;
      const storeName = sellerStoreNames.get(String(item.sellerId)) || "";
      return toPublicProduct(item, {
        seller: storeName,
        price: displayPrice,
        previousPrice: displayPrice < listPrice ? listPrice : undefined,
        discountPercent,
        promotionLabel,
        promotion,
        sellerStoreName: storeName,
        sellerBusinessType: sellerProfiles.get(String(item.sellerId))?.businessType,
        sellerBusinessVerified: sellerBusinessVerified.get(String(item.sellerId)) === true
      });
    });

    const responsePayload: Record<string, unknown> = {
      items: enrichedItems,
      source: "database",
      configured: true,
      pagination: { offset, limit, hasMore, nextOffset: hasMore ? nextOffset : null, total }
    };
    // Brand options are a facet over all eligible products matching the broad
    // query/category/seller-type filters, not just the first 24 returned items.
    if (offset === 0) responsePayload.brands = brands;
    return NextResponse.json(responsePayload, { headers: { "Cache-Control": "no-store" } });
  } catch {
    // A configured but unavailable database must not silently masquerade as a healthy preview catalogue.
    return NextResponse.json(
      { error: "Catalogue is temporarily unavailable. Please try again shortly." },
      { status: 503, headers: { "Cache-Control": "no-store" } },
    );
  }
}
