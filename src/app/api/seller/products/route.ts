import { NextResponse } from "next/server";
import { isAwaitingFirstListing } from "@/lib/vendor-subscription-pricing.mjs";
import { readJsonObjectLimited } from "@/lib/limited-json";
import { getCurrentUser } from "@/lib/auth";
import { getDatabase } from "@/lib/mongodb";
import { ensurePersonalSellerProfile, PersonalSellingAccessError } from "@/lib/personal-selling";
import { resolveActiveFeaturedPromotionKey, isProductPromotionAllowedByCalendar } from "@/lib/featured-promotion-calendar";
import { MARKETPLACE_CATEGORY_NAMES, normalizeMarketplaceCategory } from "@/lib/category-taxonomy.mjs";

export const dynamic = "force-dynamic";

type PlatformSettingsRecord = { _id: string; defaultLowStockThreshold?: number };

function slugify(value: string) {
  return value.toLowerCase().trim().replace(/[^a-z0-9]+/g, "-").replace(/(^-|-$)/g, "").slice(0, 80);
}

function normalizeImages(value: unknown) {
  if (!Array.isArray(value)) return [];
  return value.filter((item): item is string => typeof item === "string" && /^https?:\/\//i.test(item)).slice(0, 5);
}

export async function GET() {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "Authentication required." }, { status: 401 });
  if (user.role === "staff" || user.sellerStatus === "suspended") return NextResponse.json({ error: "This account cannot manage listings." }, { status: 403 });
  const products = await (await getDatabase()).collection("products")
    .find({ sellerId: user._id.toString() }).sort({ updatedAt: -1 }).limit(200).toArray();
  return NextResponse.json({ items: products }, { headers: { "Cache-Control": "no-store" } });
}

export async function POST(request: Request) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "Authentication required." }, { status: 401 });
  if (user.role === "staff" || user.sellerStatus === "suspended") return NextResponse.json({ error: "This account cannot publish listings." }, { status: 403 });

  const parsedBody = await readJsonObjectLimited(request, 16 * 1024);
  if (parsedBody.kind === "too_large") {
    return NextResponse.json({ error: "Request body is too large." }, { status: 413, headers: { "Cache-Control": "no-store" } });
  }
  if (parsedBody.kind !== "ok") {
    return NextResponse.json({ error: "Invalid request body." }, { status: 400, headers: { "Cache-Control": "no-store" } });
  }
  const body = parsedBody.value;
  const name = typeof body?.name === "string" ? body.name.trim().slice(0, 160) : "";
  const description = typeof body?.description === "string" ? body.description.trim().slice(0, 4000) : "";
  const allowedCategories = MARKETPLACE_CATEGORY_NAMES;
  const category = normalizeMarketplaceCategory(body?.category);
  const price = Number(body?.price);
  const discountPercent = Number(body?.discountPercent ?? 0);
  const rawPromotion = body.promotion && typeof body.promotion === "object" && !Array.isArray(body.promotion) ? body.promotion as Record<string, unknown> : null;
  const promotionProvided = body?.promotion !== undefined && body?.promotion !== null;
  const allowedPromotions = ["flash_sale", "limited_time_discount", "percentage_off_sale", "akwasidae", "bronya_akyedɛ", "otekokooso", "opemsuo", "black_friday", "lucky_day_sales", "akwaaba_promo", "christmas", "eid", "ramadan", "new_arrivals"];
  const promotionType = typeof rawPromotion?.type === "string" && allowedPromotions.includes(rawPromotion.type) ? rawPromotion.type : "";
  const promotionTypeValid = !promotionProvided || Boolean(rawPromotion && promotionType);
  const promotionStartsAt = promotionType === "new_arrivals" ? null : (typeof rawPromotion?.startsAt === "string" && rawPromotion.startsAt ? new Date(rawPromotion.startsAt) : null);
  const promotionEndsAt = promotionType === "new_arrivals" ? null : (typeof rawPromotion?.endsAt === "string" && rawPromotion.endsAt ? new Date(rawPromotion.endsAt) : null);
  const stock = Number(body?.stock);
  const images = normalizeImages(body?.images);
  const sizes = Array.isArray(body?.sizes) ? body.sizes.filter((v: unknown): v is string => typeof v === "string").map((v: string) => v.trim()).filter(Boolean).slice(0, 40) : [];
  const colors = Array.isArray(body?.colors) ? body.colors.filter((v: unknown): v is string => typeof v === "string").map((v: string) => v.trim()).filter(Boolean).slice(0, 40) : [];
  const brand = typeof body?.brand === "string" ? body.brand.trim().slice(0, 100) : "";
  const sku = typeof body?.sku === "string" ? body.sku.trim().slice(0, 100) : "";
  const condition = typeof body?.condition === "string" ? body.condition.trim().slice(0, 40) : "New";
  const warranty = typeof body?.warranty === "string" ? body.warranty.trim().slice(0, 300) : "";
  const shippingInfo = typeof body?.shippingInfo === "string" ? body.shippingInfo.trim().slice(0, 300) : "";
  const region = typeof body?.region === "string" ? body.region.trim().slice(0, 80) : "";
  const town = typeof body?.town === "string" ? body.town.trim().slice(0, 80) : "";

  const roundedPrice = Math.round(price * 100) / 100;
  const roundedDiscountPercent = Math.round(discountPercent * 100) / 100;
  const discountPromotion = ["flash_sale", "limited_time_discount", "percentage_off_sale"].includes(promotionType);
  const calculatedDiscountPrice = Math.round(roundedPrice * (1 - roundedDiscountPercent / 100) * 100) / 100;
  const discountPriceValid = !discountPromotion || (calculatedDiscountPrice > 0 && calculatedDiscountPrice < roundedPrice);
  const promotionDatesValid = !promotionType || promotionType === "new_arrivals" || Boolean(
    promotionStartsAt && promotionEndsAt &&
    Number.isFinite(promotionStartsAt.getTime()) && Number.isFinite(promotionEndsAt.getTime()) &&
    promotionEndsAt > new Date() &&
    promotionEndsAt > promotionStartsAt &&
    promotionEndsAt.getTime() - promotionStartsAt.getTime() <= 14 * 24 * 60 * 60 * 1000
  );
  if (!promotionTypeValid) {
    return NextResponse.json({ error: "Choose a valid promotion type." }, { status: 400 });
  }
  if (!promotionDatesValid) {
    return NextResponse.json({ error: "Enter valid promotion start and end dates. The end must be in the future, after the start, and within 14 days." }, { status: 400 });
  }
  if (!name || !description || !allowedCategories.includes(category) || !Number.isFinite(price) || !Number.isFinite(roundedPrice) || roundedPrice <= 0 || !Number.isFinite(discountPercent) || roundedDiscountPercent < 0 || roundedDiscountPercent >= 100 || !discountPriceValid || (discountPromotion && roundedDiscountPercent <= 0) || (!discountPromotion && roundedDiscountPercent > 0) || !Number.isSafeInteger(stock) || stock < 0) {
    return NextResponse.json({ error: "Name, description, a valid system category, positive price and non-negative stock are required." }, { status: 400 });
  }

  const db = await getDatabase();
  try {
    await ensurePersonalSellerProfile(db, user);
  } catch (error) {
    if (error instanceof PersonalSellingAccessError) return NextResponse.json({ error: error.message === "EMAIL_VERIFICATION_REQUIRED" ? "Verify the email on your Kejetia account before selling." : "This account cannot publish listings." }, { status: 403 });
    return NextResponse.json({ error: "Selling access is temporarily unavailable. Please try again." }, { status: 503 });
  }
  const vendorProfile = await db.collection("seller_profiles").findOne({ status: "approved", $or: [{ $or: [{ userId: user._id }, { userId: user._id.toString() }] }, { userId: user._id.toString() }] }, { projection: { vendorSubscription: 1, storeName: 1, publishStoreName: 1 } });
  const vendorSubscription = vendorProfile?.vendorSubscription;
  const subscriptionEnd = vendorSubscription?.currentPeriodEndAt instanceof Date ? vendorSubscription.currentPeriodEndAt : null;
  // Before the first listing is approved there is no trial yet: the vendor may still submit listings for review.
  if (!isAwaitingFirstListing(vendorSubscription) && (!subscriptionEnd || subscriptionEnd <= new Date() || !["trial", "active"].includes(String(vendorSubscription?.status || "")))) {
    return NextResponse.json({ error: "An active vendor trial or subscription is required to publish new listings. Subscribe or renew from your Vendor Centre." }, { status: 402, headers: { "Cache-Control": "no-store" } });
  }
  const calendarSettings = await db.collection<{ _id: string; schedule?: unknown; updatedAt?: Date; updatedBy?: unknown; defaultLowStockThreshold?: number }>("platform_settings").findOne({ _id: "featured_promotion_calendar" }, { projection: { schedule: 1 } });
  const activeSeasonalKey = resolveActiveFeaturedPromotionKey(calendarSettings?.schedule);
  if (promotionType && !isProductPromotionAllowedByCalendar(promotionType, activeSeasonalKey)) {
    return NextResponse.json({ error: "This seasonal promotion is not currently approved in the Super Admin promotion calendar. Choose the scheduled seasonal promotion or wait for its approved window." }, { status: 409, headers: { "Cache-Control": "no-store" } });
  }
  const baseSlug = slugify(name) || `product-${Date.now()}`;
  let slug = "";
  for (let suffix = 1; suffix <= 100; suffix++) {
    const candidate = suffix === 1 ? baseSlug : `${baseSlug}-${suffix}`;
    if (!(await db.collection("products").findOne({ slug: candidate }))) {
      slug = candidate;
      break;
    }
  }
  if (!slug) {
    return NextResponse.json({ error: "Unable to create a unique product URL. Please try again." }, { status: 409 });
  }

  const platformSettings = await db.collection<PlatformSettingsRecord>("platform_settings").findOne({ _id: "marketplace" }, { projection: { defaultLowStockThreshold: 1 } });
  const configuredThreshold = platformSettings?.defaultLowStockThreshold;
  const defaultLowStockThreshold = typeof configuredThreshold === "number" && Number.isSafeInteger(configuredThreshold) && configuredThreshold >= 0 && configuredThreshold <= 100000 ? configuredThreshold : 20;
  const now = new Date();
  const promotion = promotionType ? {
    type: promotionType,
    status: "active",
    startsAt: promotionType === "new_arrivals" ? now : promotionStartsAt,
    endsAt: promotionType === "new_arrivals" ? new Date(now.getTime() + 14 * 24 * 60 * 60 * 1000) : promotionEndsAt,
    ...(discountPromotion ? { discountPrice: calculatedDiscountPrice } : {}),
  } : undefined;
  const result = await db.collection("products").insertOne({
    name, slug, description, category, price: roundedPrice, discountPercent: discountPromotion ? roundedDiscountPercent : 0, ...(promotion ? { promotion } : {}), currency: "GHS",
    images, image: images[0] || "", sizes, colors, brand, sku, condition, warranty, shippingInfo, stock, lowStockThreshold: defaultLowStockThreshold, status: "pending_review", sellerId: user._id.toString(),
    sellerName: [user.firstName, user.surname].filter(Boolean).join(" ") || "Kejetia member",
    storeName: vendorProfile?.publishStoreName === true && typeof vendorProfile.storeName === "string" ? vendorProfile.storeName : "",
    region, town, featured: false,
    rating: 0, reviews: 0, createdAt: now, updatedAt: now
  });
  return NextResponse.json({
    id: result.insertedId.toString(),
    status: "pending_review",
    message: "Your listing has been submitted for review. It will appear publicly only after approval."
  }, { status: 201 });
}