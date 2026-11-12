import { NextRequest, NextResponse } from "next/server";
import { calculateProductPricing } from "@/lib/product-pricing";
import { getDatabase } from "@/lib/mongodb";
import { toPublicProduct } from "@/lib/public-product";

export const dynamic = "force-dynamic";

function escapeRegex(value: string) {
  return Array.from(value, (character) => ".^$*+?()[]{}|\\".includes(character) ? `\\${character}` : character).join("");
}

const MAX_CATALOGUE_OFFSET = 10_000;
const MAX_CATALOGUE_PRICE = 1_000_000_000;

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

  if (!process.env.MONGODB_URI) {
    return NextResponse.json(
      { error: "Catalogue is temporarily unavailable because the database is not configured." },
      { status: 503, headers: { "Cache-Control": "no-store" } },
    );
  }

  try {
    const db = await getDatabase();
    const baseFilter: Record<string, unknown> = { status: "active" };
    if (category) baseFilter.category = category;
    if (query) {
      const safeQuery = escapeRegex(query);
      baseFilter.$or = ["name", "description", "category", "brand", "sku"].map((field) => ({
        [field]: { $regex: safeQuery, $options: "i" }
      }));
    }

    // Store-name search reads only matching public profiles. Seller eligibility
    // is enforced by a database lookup in the product aggregation, avoiding a
    // full in-memory list of every seller profile or approved seller ID.
    if (query) {
      const matchingProfiles = await db.collection("seller_profiles").find(
        {
          businessType: { $in: businessType ? [businessType] : allowedBusinessTypes },
          publishStoreName: true,
          storeName: { $regex: escapeRegex(query), $options: "i" }
        },
        { projection: { userId: 1 } },
      ).toArray();
      const matchingPublicStoreIds = matchingProfiles.map((profile) => String(profile.userId));
      if (matchingPublicStoreIds.length) {
        const existingProductSearch = Array.isArray(baseFilter.$or) ? baseFilter.$or as Record<string, unknown>[] : [];
        baseFilter.$or = [...existingProductSearch, { sellerId: { $in: matchingPublicStoreIds } }];
      }
    }

    const sellerEligibilityStages: Record<string, unknown>[] = [
      {
        $addFields: {
          __sellerObjectId: {
            $convert: { input: "$sellerId", to: "objectId", onError: null, onNull: null }
          }
        }
      },
      {
        $lookup: {
          from: "users",
          let: { sellerObjectId: "$__sellerObjectId" },
          pipeline: [
            {
              $match: {
                $expr: {
                  $and: [
                    { $eq: ["$_id", "$$sellerObjectId"] },
                    { $eq: ["$role", "seller"] },
                    { $eq: ["$sellerStatus", "approved"] }
                  ]
                }
              }
            },
            { $project: { _id: 1, businessVerified: 1 } }
          ],
          as: "__approvedSeller"
        }
      },
      { $match: { $expr: { $gt: [{ $size: "$__approvedSeller" }, 0] } } }
    ];

    // Price calculations are required before filtering or sorting only when the
    // requested result depends on price. For ordinary featured/rating browsing,
    // calculate pricing only for the page that will actually be returned.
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

    const sortStage: Record<string, 1 | -1> = requestedSort === "price-low"
      ? { __effectivePrice: 1, _id: 1 }
      : requestedSort === "price-high"
        ? { __effectivePrice: -1, _id: 1 }
        : requestedSort === "rating"
          ? { rating: -1, createdAt: -1, _id: 1 }
          : { featured: -1, createdAt: -1, _id: 1 };
    const requiresEffectivePriceBeforePagination =
      requestedSort === "price-low" ||
      requestedSort === "price-high" ||
      minPrice !== null ||
      maxPrice !== null ||
      dealsOnly;

    const pricingStages: Record<string, unknown>[] = [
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
      },
      // A separate stage is required because sibling fields created in one
      // $addFields stage cannot reference one another.
      { $addFields: { __hasDiscount: { $lt: ["$__effectivePrice", "$__listPrice"] } } }
    ];

    const pipeline: Record<string, unknown>[] = [
      { $match: baseFilter },
      ...sellerEligibilityStages,
      ...(requiresEffectivePriceBeforePagination ? pricingStages : []),
      ...(dealsOnly ? [{ $match: { __hasDiscount: true } }] : []),
      ...(advancedConditions.length ? [{ $match: { $and: advancedConditions } }] : []),
      {
        $facet: {
          items: [
            { $sort: sortStage },
            { $skip: offset },
            { $limit: limit + 1 },
            ...(!requiresEffectivePriceBeforePagination ? pricingStages : [])
          ],
          total: [{ $count: "total" }]
        }
      }
    ];

    const [aggregationRows, brandRows] = await Promise.all([
      db.collection("products").aggregate(pipeline, { allowDiskUse: true }).toArray(),
      offset === 0
        ? db.collection("products").aggregate([
            { $match: baseFilter },
            ...sellerEligibilityStages,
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
    const brands = brandRows
      .map((brandResult) => String(brandResult._id || "").trim())
      .filter((value) => value.length > 0);
    const pageSellerIds = [...new Set(items.map((item) => String(item.sellerId)))];
    const profiles = pageSellerIds.length
      ? await db.collection("seller_profiles").find(
          {
            userId: { $in: pageSellerIds },
            businessType: { $in: businessType ? [businessType] : allowedBusinessTypes }
          },
          { projection: { userId: 1, businessType: 1, storeName: 1, publishStoreName: 1 } },
        ).toArray()
      : [];
    const sellerProfiles = new Map(profiles.map((profile) => [String(profile.userId), profile]));
    const sellerStoreNames = new Map(profiles.map((profile) => [
      String(profile.userId),
      profile.publishStoreName === true && typeof profile.storeName === "string" ? profile.storeName.trim() : ""
    ]));

    const enrichedItems = items.map((item) => {
      // A MongoDB record is intentionally treated as untrusted input here.
      // Project only the supported promotion fields before pricing so malformed
      // legacy records cannot leak arbitrary fields into the public response.
      const rawPromotion = item.promotion && typeof item.promotion === "object" && !Array.isArray(item.promotion)
        ? item.promotion as Record<string, unknown>
        : null;
      const promotion = rawPromotion ? {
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
        sellerStoreName: storeName,
        sellerBusinessType: sellerProfiles.get(String(item.sellerId))?.businessType,
        sellerBusinessVerified: Array.isArray(item.__approvedSeller) &&
          (item.__approvedSeller[0] as Record<string, unknown> | undefined)?.businessVerified === true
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
