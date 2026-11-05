import { NextResponse } from "next/server";
import { readJsonObjectLimited } from "@/lib/limited-json";
import { ObjectId } from "mongodb";
import { getCurrentUser } from "@/lib/auth";
import { getDatabase } from "@/lib/mongodb";

export const dynamic = "force-dynamic";

type RouteContext = { params: Promise<{ id: string }> };

const allowedPromotions = [
  "flash_sale", "limited_time_discount", "percentage_off_sale", "akwasidae",
  "bronya_akyedɛ", "otekokooso", "opemsuo", "black_friday", "lucky_day_sales",
  "akwaaba_promo", "new_arrivals"
];
const discountPromotions = ["flash_sale", "limited_time_discount", "percentage_off_sale"];
const maxPromotionDuration = 14 * 24 * 60 * 60 * 1000;

export async function PATCH(request: Request, context: RouteContext) {
  const user = await getCurrentUser();
  if (!user) {
    return NextResponse.json({ error: "Authentication required." }, { status: 401 });
  }
  if (user.role !== "seller" || user.sellerStatus !== "approved") {
    return NextResponse.json({ error: "Approved seller access required." }, { status: 403 });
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
  const endPromotion = body.endPromotion === true;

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
  const products = db.collection("products");
  // Always scope the write by the authenticated seller, not just the supplied product ID.
  const existing = await products.findOne({ _id: new ObjectId(id), sellerId: user._id.toString() });
  if (!existing) {
    return NextResponse.json({ error: "Product not found in your inventory." }, { status: 404 });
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
      const isDiscount = discountPromotions.includes(type);
      const listPrice = Math.round(Number(existing.price) * 100) / 100;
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

  const clearPromotion = updates.__clearPromotion === true;
  delete updates.__clearPromotion;
  const updateDocument: { $set: Record<string, unknown>; $unset?: Record<string, ""> } = { $set: updates };
  if (clearPromotion) {
    updateDocument.$unset = { promotion: "" };
  }

  await products.updateOne(
    { _id: new ObjectId(id), sellerId: user._id.toString() },
    updateDocument,
  );

  return NextResponse.json({ message: endPromotion ? "Promotion ended successfully." : hasPromotion ? "Product promotion updated successfully." : "Inventory updated successfully." }, { headers: { "Cache-Control": "no-store" } });
}
