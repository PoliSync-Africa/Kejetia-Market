import { NextResponse } from "next/server";
import { readJsonObjectLimited } from "@/lib/limited-json";
import { ObjectId } from "mongodb";
import { getCurrentUser } from "@/lib/auth";
import { getDatabase } from "@/lib/mongodb";
import { resolveActiveFeaturedPromotionKey, isProductPromotionAllowedByCalendar } from "@/lib/featured-promotion-calendar";
import { MARKETPLACE_CATEGORY_NAMES, normalizeMarketplaceCategory } from "@/lib/category-taxonomy.mjs";

export const dynamic = "force-dynamic";

type RouteContext = { params: Promise<{ id: string }> };

const allowedPromotions = [
  "flash_sale", "limited_time_discount", "percentage_off_sale", "akwasidae",
  "bronya_akyedɛ", "otekokooso", "opemsuo", "black_friday", "lucky_day_sales",
  "akwaaba_promo", "christmas", "eid", "ramadan", "new_arrivals"
];
const discountPromotions = ["flash_sale", "limited_time_discount", "percentage_off_sale"];
const maxPromotionDuration = 14 * 24 * 60 * 60 * 1000;

function isAllowedProductImageUrl(value: string, publicUrl: string): boolean {
  try {
    const imageUrl = new URL(value);
    const storageUrl = new URL(publicUrl);
    if (imageUrl.protocol !== storageUrl.protocol ||
        imageUrl.origin !== storageUrl.origin ||
        imageUrl.username || imageUrl.password ||
        imageUrl.search || imageUrl.hash) {
      return false;
    }
    const basePath = storageUrl.pathname.endsWith("/") ? storageUrl.pathname.slice(0, -1) : storageUrl.pathname;
    return imageUrl.pathname.startsWith(`${basePath}/`) &&
      !imageUrl.pathname.split("/").some((segment) => {
        try { return decodeURIComponent(segment) === ".."; } catch { return true; }
      });
  } catch {
    return false;
  }
}

const allowedCategories = MARKETPLACE_CATEGORY_NAMES;

function slugify(value: string) {
  return value.toLowerCase().trim().replace(/[^a-z0-9]+/g, "-").replace(/(^-|-$)/g, "").slice(0, 80);
}

export async function PATCH(request: Request, context: RouteContext) {
  const user = await getCurrentUser();
  if (!user) {
    return NextResponse.json({ error: "Authentication required." }, { status: 401 });
  }
  if (user.role === "staff" || user.sellerStatus === "suspended") {
    return NextResponse.json({ error: "This account cannot manage listings." }, { status: 403 });
  }

  const { id } = await context.params;
  if (!ObjectId.isValid(id)) {
    return NextResponse.json({ error: "Invalid product identifier." }, { status: 400 });
  }

  const parsedBody = await readJsonObjectLimited(request, 16 * 1024);
  if (parsedBody.kind === "too_large") {
    return NextResponse.json({ error: "Request body is too large." }, { status: 413, headers: { "Cache-Control": "no-store" } });
  }
  if (parsedBody.kind !== "ok") {
    return NextResponse.json({ error: "Invalid request body." }, { status: 400, headers: { "Cache-Control": "no-store" } });
  }
  const body = parsedBody.value;
  if (!body || typeof body !== "object" || Array.isArray(body)) {
    return NextResponse.json({ error: "A valid product update is required." }, { status: 400 });
  }

  const updates: Record<string, unknown> = { updatedAt: new Date() };
  const hasStock = Object.prototype.hasOwnProperty.call(body, "stock");
  const hasThreshold = Object.prototype.hasOwnProperty.call(body, "lowStockThreshold");
  const hasPromotion = Object.prototype.hasOwnProperty.call(body, "promotion");
  const hasName = Object.prototype.hasOwnProperty.call(body, "name");
  const hasDescription = Object.prototype.hasOwnProperty.call(body, "description");
  const hasCategory = Object.prototype.hasOwnProperty.call(body, "category");
  const hasPrice = Object.prototype.hasOwnProperty.call(body, "price");
  const hasImages = Object.prototype.hasOwnProperty.call(body, "images");
  const hasSizes = Object.prototype.hasOwnProperty.call(body, "sizes");
  const hasColors = Object.prototype.hasOwnProperty.call(body, "colors");
  const hasBrand = Object.prototype.hasOwnProperty.call(body, "brand");
  const hasSku = Object.prototype.hasOwnProperty.call(body, "sku");
  const hasCondition = Object.prototype.hasOwnProperty.call(body, "condition");
  const hasWarranty = Object.prototype.hasOwnProperty.call(body, "warranty");
  const hasShippingInfo = Object.prototype.hasOwnProperty.call(body, "shippingInfo");
  const hasRegion = Object.prototype.hasOwnProperty.call(body, "region");
  const hasTown = Object.prototype.hasOwnProperty.call(body, "town");
  const hasStatus = Object.prototype.hasOwnProperty.call(body, "status");
  const endPromotion = body.endPromotion === true;

  if (hasName) {
    if (typeof body.name !== "string" || !body.name.trim() || body.name.trim().length > 160) {
      return NextResponse.json({ error: "Product name must be between 1 and 160 characters." }, { status: 400 });
    }
    updates.name = body.name.trim();
  }
  if (hasDescription) {
    if (typeof body.description !== "string" || !body.description.trim() || body.description.trim().length > 4000) {
      return NextResponse.json({ error: "Product description must be between 1 and 4,000 characters." }, { status: 400 });
    }
    updates.description = body.description.trim();
  }
  if (hasCategory) {
    const category = normalizeMarketplaceCategory(body.category);
    if (!category || !allowedCategories.includes(category)) {
      return NextResponse.json({ error: "Choose a valid system product category." }, { status: 400 });
    }
    updates.category = category;
  }
  if (hasPrice) {
    if (typeof body.price !== "number" || !Number.isFinite(body.price) || body.price <= 0) {
      return NextResponse.json({ error: "Product price must be a positive amount in GHS." }, { status: 400 });
    }
    const roundedPrice = Math.round(body.price * 100) / 100;
    if (!Number.isFinite(roundedPrice) || roundedPrice <= 0) {
      return NextResponse.json({ error: "Product price must be a positive amount in GHS." }, { status: 400 });
    }
    updates.price = roundedPrice;
  }
  if (hasImages) {
    if (!Array.isArray(body.images) || body.images.length > 5 ||
        body.images.some((image: unknown) => typeof image !== "string" || image.trim().length > 2048)) {
      return NextResponse.json({ error: "Provide up to five valid image URLs." }, { status: 400 });
    }
    const images = body.images.map((image: string) => image.trim()).filter(Boolean);
    const publicUrl = process.env.R2_PUBLIC_URL;
    if (images.length > 0 && !publicUrl) {
      return NextResponse.json({ error: "Image storage is not configured. Contact support before changing product photos." }, { status: 503 });
    }
    if (publicUrl && images.some((image: string) => !isAllowedProductImageUrl(image, publicUrl))) {
      return NextResponse.json({ error: "Product photos must use the approved Kejetia image storage URL." }, { status: 400 });
    }
    updates.images = images;
    updates.image = images[0] || "";
  }
  for (const [field, label] of [["sizes", "sizes"], ["colors", "colors"]] as const) {
    if (Object.prototype.hasOwnProperty.call(body, field)) {
      const value = body[field];
      if (!Array.isArray(value) || value.length > 40 || value.some((item: unknown) => typeof item !== "string" || item.length > 100)) {
        return NextResponse.json({ error: `Provide up to 40 valid ${label} values.` }, { status: 400 });
      }
      updates[field] = value.map((item: string) => item.trim()).filter(Boolean);
    }
  }
  for (const [field, label, maxLength] of [
    ["brand", "Brand", 100], ["sku", "SKU", 100], ["condition", "Condition", 40],
    ["warranty", "Warranty", 300], ["shippingInfo", "Shipping information", 300]
  ] as const) {
    if (Object.prototype.hasOwnProperty.call(body, field)) {
      const value = body[field];
      if (typeof value !== "string" || value.trim().length > maxLength) {
        return NextResponse.json({ error: `${label} must be text of at most ${maxLength} characters.` }, { status: 400 });
      }
      updates[field] = value.trim();
    }
  }
  if (hasRegion) {
    if (typeof body.region !== "string" || body.region.trim().length > 80) return NextResponse.json({ error: "Region must be text of at most 80 characters." }, { status: 400 });
    updates.region = body.region.trim();
  }
  if (hasTown) {
    if (typeof body.town !== "string" || body.town.trim().length > 80) return NextResponse.json({ error: "Town or city must be text of at most 80 characters." }, { status: 400 });
    updates.town = body.town.trim();
  }
  if (hasStatus) {
    if (body.status !== "active" && body.status !== "paused") {
      return NextResponse.json({ error: "Product status must be active or paused." }, { status: 400 });
    }
    updates.status = body.status;
  }

  if (hasStock) {
    const stockValue = body.stock;
    if (typeof stockValue !== "number" || !Number.isSafeInteger(stockValue) || stockValue < 0 || stockValue > 100000000) {
      return NextResponse.json({ error: "Stock must be a whole number between 0 and 100,000,000." }, { status: 400 });
    }
    updates.stock = stockValue;
  }
  if (hasThreshold) {
    const thresholdValue = body.lowStockThreshold;
    if (typeof thresholdValue !== "number" || !Number.isSafeInteger(thresholdValue) || thresholdValue < 1 || thresholdValue > 1000000) {
      return NextResponse.json({ error: "Low-stock threshold must be a whole number between 1 and 1,000,000." }, { status: 400 });
    }
    updates.lowStockThreshold = thresholdValue;
  }

  const db = await getDatabase();
  const calendarSettings = await db.collection<{ _id: string; schedule?: unknown; updatedAt?: Date; updatedBy?: unknown; defaultLowStockThreshold?: number }>("platform_settings").findOne({ _id: "featured_promotion_calendar" }, { projection: { schedule: 1 } });
  const activeSeasonalKey = resolveActiveFeaturedPromotionKey(calendarSettings?.schedule);
  const products = db.collection("products");
  // Always scope the write by the authenticated seller, not just the supplied product ID.
  const existing = await products.findOne({ _id: new ObjectId(id), sellerId: user._id.toString() });
  if (!existing) {
    return NextResponse.json({ error: "Product not found in your inventory." }, { status: 404 });
  }
  if (existing.status === "archived") {
    return NextResponse.json({ error: "Archived products cannot be edited. Create a new listing if you need to relist this item." }, { status: 409 });
  }
  // Sellers may only manage listings that are already active or paused.
  // This also blocks inactive listings disabled by subscription expiry: editing
  // their details must not route them through review and restore marketplace visibility.
  const sellerManageableStatuses = ["active", "paused"];
  if (!sellerManageableStatuses.includes(String(existing.status))) {
    return NextResponse.json({
      error: "Listings that are inactive, awaiting review, or blocked by moderation can only be restored by an authorised administrator or the applicable subscription renewal."
    }, { status: 403, headers: { "Cache-Control": "no-store" } });
  }

  if (hasName) {
    const baseSlug = slugify(String(updates.name)) || `product-${id.slice(-8)}`;
    let nextSlug = "";
    for (let suffix = 1; suffix <= 100; suffix++) {
      const candidate = suffix === 1 ? baseSlug : `${baseSlug}-${suffix}`;
      if (!(await products.findOne({ slug: candidate, _id: { $ne: new ObjectId(id) } }, { projection: { _id: 1 } }))) {
        nextSlug = candidate;
        break;
      }
    }
    if (!nextSlug) {
      return NextResponse.json({ error: "Unable to create a unique product URL. Please try a different name." }, { status: 409 });
    }
    updates.slug = nextSlug;
  }

  if (hasPrice && !hasPromotion && !endPromotion && existing.promotion?.status === "active" &&
      discountPromotions.includes(existing.promotion?.type)) {
    const discountPercent = Number(existing.discountPercent ?? 0);
    const newPrice = Number(updates.price);
    const discountPrice = Math.round(newPrice * (1 - discountPercent / 100) * 100) / 100;
    if (!Number.isFinite(discountPercent) || discountPercent <= 0 || discountPercent >= 100 ||
        discountPrice <= 0 || discountPrice >= newPrice) {
      return NextResponse.json({
        error: "End the current discount promotion before changing this price; the new price would make the saved discount invalid."
      }, { status: 409 });
    }
    updates.promotion = { ...existing.promotion, discountPrice };
  }

  if (endPromotion) {
    if (!existing.promotion) {
      return NextResponse.json({ error: "This product has no promotion to end." }, { status: 409 });
    }
    updates["promotion.status"] = "ended";
    updates.discountPercent = 0;
  } else if (hasPromotion) {
    if (body.promotion === null) {
      updates.discountPercent = 0;
      updates.__clearPromotion = true;
    } else {
      const promotion = body.promotion;
      const promotionObject = promotion && typeof promotion === "object" && !Array.isArray(promotion)
        ? promotion as Record<string, unknown>
        : null;
      if (!promotionObject || typeof promotionObject.type !== "string" || !allowedPromotions.includes(promotionObject.type)) {
        return NextResponse.json({ error: "Choose a valid promotion type." }, { status: 400 });
      }
      const type = promotionObject.type;
      if (!isProductPromotionAllowedByCalendar(type, activeSeasonalKey)) {
        return NextResponse.json({ error: "This seasonal promotion is not currently approved in the Super Admin promotion calendar. Choose the scheduled seasonal promotion or wait for its approved window." }, { status: 409, headers: { "Cache-Control": "no-store" } });
      }
      const isDiscount = discountPromotions.includes(type);
      const listPrice = Math.round(Number(updates.price ?? existing.price) * 100) / 100;
      const discountPercent = Number(body.discountPercent ?? 0);
      const roundedDiscountPercent = Math.round(discountPercent * 100) / 100;
      if (!Number.isFinite(discountPercent) || roundedDiscountPercent < 0 || roundedDiscountPercent >= 100) {
        return NextResponse.json({ error: "Enter a valid discount percentage from 0% up to, but not including, 100%." }, { status: 400 });
      }
      let startsAt: Date;
      let endsAt: Date;
      const now = new Date();

      if (type === "new_arrivals") {
        // Start the campaign when the seller saves it, including for older listings.
        startsAt = now;
        endsAt = new Date(now.getTime() + maxPromotionDuration);
      } else {
        startsAt = typeof promotionObject.startsAt === "string" ? new Date(promotionObject.startsAt) : new Date(Number.NaN);
        endsAt = typeof promotionObject.endsAt === "string" ? new Date(promotionObject.endsAt) : new Date(Number.NaN);
        if (!Number.isFinite(startsAt.getTime()) || !Number.isFinite(endsAt.getTime()) ||
            endsAt <= now || endsAt <= startsAt || endsAt.getTime() - startsAt.getTime() > maxPromotionDuration) {
          return NextResponse.json({ error: "Enter valid promotion start and end dates. The end must be in the future, after the start, and within 14 days." }, { status: 400 });
        }
      }

      let discountPrice: number | undefined;
      if (isDiscount) {
        if (!Number.isFinite(discountPercent) || roundedDiscountPercent <= 0 || roundedDiscountPercent >= 100) {
          return NextResponse.json({ error: "Enter a discount greater than 0% and less than 100%." }, { status: 400 });
        }
        discountPrice = Math.round(listPrice * (1 - roundedDiscountPercent / 100) * 100) / 100;
        if (!Number.isFinite(listPrice) || listPrice <= 0 || discountPrice <= 0 || discountPrice >= listPrice) {
          return NextResponse.json({ error: "This discount would not produce a valid lower price. Check the product price and discount percentage." }, { status: 400 });
        }
      } else if (roundedDiscountPercent > 0) {
        return NextResponse.json({ error: "Only discount promotions can reduce the product price." }, { status: 400 });
      }

      updates.promotion = {
        type,
        status: "active",
        startsAt,
        endsAt,
        ...(discountPrice !== undefined ? { discountPrice } : {})
      };
      updates.discountPercent = isDiscount ? roundedDiscountPercent : 0;
    }
  }

  if (Object.keys(updates).length === 1) {
    return NextResponse.json({ error: "No supported inventory or promotion changes were supplied." }, { status: 400 });
  }

  const hasProductDetails = hasName || hasDescription || hasCategory || hasPrice || hasImages ||
    hasSizes || hasColors || hasBrand || hasSku || hasCondition || hasWarranty || hasShippingInfo;
  // Record the listing's intended visibility before moderation so approval does not
  // accidentally publish a listing that the seller had paused.
  if (hasProductDetails) {
    const reviewReturnStatus = existing.status === "paused" ? "paused" : "active";
    updates.reviewReturnStatus = reviewReturnStatus;
    updates.status = "pending_review";
  }

  const clearPromotion = updates.__clearPromotion === true;
  delete updates.__clearPromotion;
  const updateDocument: { $set: Record<string, unknown>; $unset?: Record<string, ""> } = { $set: updates };
  if (clearPromotion) {
    updateDocument.$unset = { promotion: "" };
  }

  const updateResult = await products.updateOne(
    { _id: new ObjectId(id), sellerId: user._id.toString(), status: existing.status },
    updateDocument,
  );
  if (updateResult.matchedCount !== 1) {
    return NextResponse.json({ error: "This product changed while you were editing it. Refresh your inventory and try again." }, { status: 409 });
  }

  const message = hasProductDetails
    ? "Product details saved and submitted for approval. The listing remains hidden until an authorised moderator approves it."
    : endPromotion
      ? "Promotion ended successfully."
      : hasPromotion
        ? "Product promotion updated successfully."
        : hasStatus
          ? (body.status === "paused" ? "Product paused and hidden from the marketplace." : "Product reactivated and visible on the marketplace.")
          : "Inventory updated successfully.";
  return NextResponse.json({ message }, { headers: { "Cache-Control": "no-store" } });
}

export async function DELETE(_request: Request, context: RouteContext) {
  const user = await getCurrentUser();
  if (!user) {
    return NextResponse.json({ error: "Authentication required." }, { status: 401 });
  }
  if (user.role === "staff" || user.sellerStatus === "suspended") {
    return NextResponse.json({ error: "This account cannot manage listings." }, { status: 403 });
  }

  const { id } = await context.params;
  if (!ObjectId.isValid(id)) {
    return NextResponse.json({ error: "Invalid product identifier." }, { status: 400 });
  }

  const db = await getDatabase();
  const products = db.collection("products");
  const productId = new ObjectId(id);
  const existing = await products.findOne({ _id: productId, sellerId: user._id.toString() });
  if (!existing) {
    return NextResponse.json({ error: "Product not found in your inventory." }, { status: 404 });
  }
  if (existing.status === "archived") {
    return NextResponse.json({ message: "Product is already archived." }, { headers: { "Cache-Control": "no-store" } });
  }

  // Soft-archive instead of hard deletion so historical orders and financial records remain auditable.
  const set: Record<string, unknown> = {
    status: "archived",
    archivedAt: new Date(),
    updatedAt: new Date(),
    discountPercent: 0
  };
  if (existing.promotion) set["promotion.status"] = "ended";
  const result = await products.updateOne(
    { _id: productId, sellerId: user._id.toString(), status: { $ne: "archived" } },
    { $set: set }
  );
  if (result.matchedCount !== 1) {
    return NextResponse.json({ error: "This product changed while it was being archived. Refresh inventory and try again." }, { status: 409 });
  }
  return NextResponse.json({ message: "Product archived. Its order history has been preserved." }, { headers: { "Cache-Control": "no-store" } });
}
