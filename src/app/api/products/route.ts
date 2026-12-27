import { NextRequest, NextResponse } from "next/server";
import { ObjectId } from "mongodb";
import { calculateProductPricing } from "@/lib/product-pricing";
import { getDatabase } from "@/lib/mongodb";
import { toPublicProduct } from "@/lib/public-product";
import { resolveVendorListingDisplay } from "@/lib/vendor-listing-display";
import { FEATURED_SEASONAL_PROMOTIONS, resolveActiveFeaturedPromotionKey, isProductPromotionAllowedByCalendar } from "@/lib/featured-promotion-calendar";
import { marketplaceCategoryAliases, normalizeMarketplaceCategory } from "@/lib/category-taxonomy.mjs";

export const dynamic = "force-dynamic";

function escapeRegex(value: string) {
  return Array.from(value, (character) => ".^$*+?()[]{}|\\".includes(character) ? `\\${character}` : character).join("");
}

const MAX_CATALOGUE_OFFSET = 10_000;
const MAX_CATALOGUE_PRICE = 1_000_000_000;

export async function GET(request: NextRequest) {
  const query = request.nextUrl.searchParams.get("q")?.trim().slice(0, 100) || "";
  const requestedCategory = request.nextUrl.searchParams.get("category")?.trim().slice(0, 80) || "";
  const category = requestedCategory ? normalizeMarketplaceCategory(requestedCategory) : "";
  if (requestedCategory && !category) {
    return NextResponse.json({ error: "Product category is invalid." }, { status: 400, headers: { "Cache-Control": "no-store" } });
  }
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
    if (category) {
      const categoryValues = marketplaceCategoryAliases(category);
      baseFilter.category = { $in: categoryValues.map((value) => new RegExp("^" + escapeRegex(value) + "$", "i")) };
    }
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
      { projection: { userId: 1, businessType: 1, storeName: 1, publishStoreName: 1, vendorSubscription: 1, phone: 1, whatsappPhone: 1, whatsappSameAsPhone: 1, region: 1, townCity: 1 } },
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
          { _id: { $in: validSellerObjectIds }, role: { $in: ["buyer", "seller"] }, sellerStatus: "approved" },
          { projection: { _id: 1, businessVerified: 1, displayName: 1, firstName: 1, surname: 1, phone: 1, whatsappPhone: 1 } },
        ).toArray()
      : [];
    const approvedSellerIds = approvedUsers.map((user) => String(user._id));

    // Personal listings use the same account identity but do not require a shop
    // profile or vendor subscription. Publication still requires moderation.
    const personalOwnerIds = await db.collection("products").distinct("sellerId", {
      status: "active",
      sellerMode: { $in: ["personal", "shop"] }
    });
    const personalOwnerObjectIds = personalOwnerIds
      .filter((id): id is string => typeof id === "string" && /^[a-f0-9]{24}$/i.test(id))
      .map((id) => new ObjectId(id));
    const personalUsers = personalOwnerObjectIds.length
      ? await db.collection("users").find({
          _id: { $in: personalOwnerObjectIds },
          $or: [{ role: "buyer" }, { role: "seller", sellerStatus: { $nin: ["approved", "suspended"] } }],
          sellerStatus: { $ne: "suspended" },
          disabledAt: null,
          suspendedAt: null,
          "accountGovernance.status": { $ne: "suspended" }
        }, { projection: { _id: 1, businessVerified: 1, displayName: 1, firstName: 1, surname: 1, phone: 1, whatsappPhone: 1 } }).toArray()
      : [];
    const personalSellerIds = personalUsers.map((user) => String(user._id));
    const eligibleSellerIds = [...new Set([...approvedSellerIds, ...personalSellerIds])];

    if (!eligibleSellerIds.length) {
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
    baseFilter.$and = [
      ...(Array.isArray(baseFilter.$and) ? baseFilter.$and as Record<string, unknown>[] : []),
      { $or: [
        { sellerMode: { $ne: "shop" }, sellerId: { $in: eligibleSellerIds } },
        { sellerMode: "shop", sellerId: { $in: approvedSellerIds } }
      ] }
    ];
    delete baseFilter.sellerId;

    const sellerUsers = new Map([...approvedUsers, ...personalUsers].map((user) => [String(user._id), user]));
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
      const sellerId = String(item.sellerId);
      const profile = sellerProfiles.get(sellerId);
      const seller = sellerUsers.get(sellerId);
      const publicShop = item.sellerMode === "shop" && profile?.publishStoreName === true;
      const display = resolveVendorListingDisplay({
        shopName: publicShop ? profile?.storeName : "",
        displayName: seller?.displayName,
        firstName: seller?.firstName,
        surname: seller?.surname,
        shopPhone: publicShop ? profile?.phone : "",
        personalPhone: item.sellerPhone || seller?.phone,
        shopWhatsapp: publicShop ? (profile?.whatsappSameAsPhone !== false ? (profile?.phone || profile?.whatsappPhone) : profile?.whatsappPhone) : "",
        personalWhatsapp: item.sellerWhatsappPhone || seller?.whatsappPhone,
        shopRegion: publicShop ? profile?.region : "",
        shopTown: publicShop ? profile?.townCity : "",
        listingRegion: item.sellerRegion || item.region,
        listingTown: item.sellerTownCity || item.town,
      });
      const storeName = publicShop && typeof profile?.storeName === "string" ? profile.storeName.trim() : "";
      return toPublicProduct(item, {
        seller: display.sellerName,
        price: displayPrice,
        previousPrice: displayPrice < listPrice ? listPrice : undefined,
        discountPercent,
        promotionLabel,
        promotion,
        sellerStoreName: display.sellerName,
        sellerBusinessType: profile?.businessType,
        sellerBusinessVerified: seller?.businessVerified === true,
        sellerLocation: display.location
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
