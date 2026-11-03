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
  const toTimestamp = (value: unknown) => {
    if (!value) return null;
    const timestamp = value instanceof Date
      ? value.getTime()
      : new Date(value as string | number).getTime();
    return Number.isFinite(timestamp) ? timestamp : Number.NaN;
  };
  const startsAt = toTimestamp(promotion?.startsAt);
  const endsAt = toTimestamp(promotion?.endsAt);
  // Campaign visibility is independent of whether the campaign reduces price.
  const promotionWindowActive = promotion?.status === "active" &&
    startsAt !== null && Number.isFinite(startsAt) && startsAt <= now &&
    endsAt !== null && Number.isFinite(endsAt) && endsAt > now;
  const promotionActive = promotionWindowActive &&
    Number(promotion?.discountPrice) > 0 &&
    Number(promotion?.discountPrice) < listPrice;
  const sellerDiscountPercent = Number(product.discountPercent || 0);
  // Do not fall back to a stored percentage after a promotion expires or is invalid.
  const sellerDiscountActive = !promotion && Number.isFinite(sellerDiscountPercent) &&
    sellerDiscountPercent > 0 && sellerDiscountPercent < 100;
  const price = Math.round((promotionActive
    ? Number(promotion?.discountPrice)
    : sellerDiscountActive
      ? listPrice * (1 - sellerDiscountPercent / 100)
      : listPrice) * 100) / 100;
  return {
    listPrice,
    price,
    promotionWindowActive,
    promotionActive,
    discountPercent: listPrice > price ? Math.round((1 - price / listPrice) * 10000) / 100 : 0
  };
}
