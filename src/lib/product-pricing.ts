export type ProductPromotionPricingInput = {
  price?: unknown;
  discountPercent?: unknown;
  promotion?: {
    status?: unknown;
    startsAt?: unknown;
    endsAt?: unknown;
    discountPrice?: unknown;
    label?: unknown;
  } | null;
};

export function calculateProductPricing(product: ProductPromotionPricingInput, now = Date.now()) {
  const listPrice = Math.round(Math.max(0, Number(product.price) || 0) * 100) / 100;
  const promotion = product.promotion;
  const startsAt = promotion?.startsAt ? new Date(promotion.startsAt as string | number | Date).getTime() : null;
  const endsAt = promotion?.endsAt ? new Date(promotion.endsAt as string | number | Date).getTime() : null;
  const promotionActive = promotion?.status === "active" &&
    (startsAt === null || (Number.isFinite(startsAt) && startsAt <= now)) &&
    (endsAt === null || (Number.isFinite(endsAt) && endsAt >= now)) &&
    Number(promotion.discountPrice) > 0 &&
    Number(promotion.discountPrice) < listPrice;
  const sellerDiscountPercent = Number(product.discountPercent || 0);
  const sellerDiscountActive = !promotionActive && Number.isFinite(sellerDiscountPercent) &&
    sellerDiscountPercent > 0 && sellerDiscountPercent < 100;
  const price = Math.round((promotionActive
    ? Number(promotion?.discountPrice)
    : sellerDiscountActive
      ? listPrice * (1 - sellerDiscountPercent / 100)
      : listPrice) * 100) / 100;
  return {
    listPrice,
    price,
    promotionActive,
    discountPercent: listPrice > price ? Math.round((1 - price / listPrice) * 10000) / 100 : 0
  };
}
