export const FEATURED_SEASONAL_PROMOTIONS = [
  { key: "black-friday", label: "Black Friday", types: ["black_friday"] },
  { key: "akwaaba", label: "Akwaaba Sales", types: ["akwaaba_promo"] },
  { key: "christmas", label: "Christmas Offers", types: ["christmas"] },
  { key: "eid", label: "Happy Eid / Ramadan", types: ["eid", "ramadan"] },
  { key: "akwasidae", label: "Akwasidae", types: ["akwasidae"] },
  { key: "lucky-day-sales", label: "Lucky Day Sales", types: ["lucky_day_sales"] },
  { key: "bronya-akyedee", label: "Bronya Akyedeɛ", types: ["bronya_akyedɛ"] },
  { key: "otekokooso", label: "Otekokooso", types: ["otekokooso"] },
  { key: "opemsuo", label: "Opemsuo", types: ["opemsuo"] }
] as const;

export type FeaturedSeasonalPromotionKey = typeof FEATURED_SEASONAL_PROMOTIONS[number]["key"];
export type FeaturedPromotionScheduleEntry = { key: FeaturedSeasonalPromotionKey; startsAt: string; endsAt: string };

export function isFeaturedSeasonalPromotionKey(value: unknown): value is FeaturedSeasonalPromotionKey {
  return typeof value === "string" && FEATURED_SEASONAL_PROMOTIONS.some((item) => item.key === value);
}

export function resolveActiveFeaturedPromotionKey(schedule: unknown, now = new Date()): FeaturedSeasonalPromotionKey | null {
  if (!Array.isArray(schedule)) return null;
  const active = schedule.filter((candidate): candidate is Record<string, unknown> => {
    if (!candidate || typeof candidate !== "object" || Array.isArray(candidate)) return false;
    if (!isFeaturedSeasonalPromotionKey(candidate.key)) return false;
    const startsAt = typeof candidate.startsAt === "string" ? Date.parse(candidate.startsAt) : NaN;
    const endsAt = typeof candidate.endsAt === "string" ? Date.parse(candidate.endsAt) : NaN;
    return Number.isFinite(startsAt) && Number.isFinite(endsAt) && startsAt <= now.getTime() && endsAt > now.getTime();
  });
  if (active.length !== 1) return null;
  return active[0].key as FeaturedSeasonalPromotionKey;
}

export function isProductPromotionAllowedByCalendar(type: unknown, activeKey: FeaturedSeasonalPromotionKey | null): boolean {
  if (typeof type !== "string") return true;
  const seasonal = FEATURED_SEASONAL_PROMOTIONS.find((item) => (item.types as readonly string[]).includes(type));
  return !seasonal || seasonal.key === activeKey;
}

export function getActiveFeaturedPromotionLabel(key: FeaturedSeasonalPromotionKey | null): string | null {
  return key ? FEATURED_SEASONAL_PROMOTIONS.find((item) => item.key === key)?.label || null : null;
}
