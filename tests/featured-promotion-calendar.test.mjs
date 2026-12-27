import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import {
  FEATURED_SEASONAL_PROMOTIONS,
  resolveActiveFeaturedPromotionKey,
  isProductPromotionAllowedByCalendar,
} from "../src/lib/featured-promotion-calendar.ts";

const now = new Date("2026-11-21T12:00:00.000Z");

test("featured seasonal calendar activates only the scheduled promotion window", () => {
  const schedule = [
    { key: "christmas", startsAt: "2026-12-01T00:00:00.000Z", endsAt: "2026-12-31T23:59:59.000Z" },
    { key: "eid", startsAt: "2026-11-01T00:00:00.000Z", endsAt: "2026-11-30T23:59:59.000Z" },
  ];
  assert.equal(resolveActiveFeaturedPromotionKey(schedule, now), "eid");
  assert.equal(resolveActiveFeaturedPromotionKey(schedule, new Date("2026-12-10T00:00:00.000Z")), "christmas");
  assert.equal(resolveActiveFeaturedPromotionKey(schedule, new Date("2027-01-01T00:00:00.000Z")), null);
});

test("seasonal vendor promotions are blocked unless their season is currently selected", () => {
  assert.equal(isProductPromotionAllowedByCalendar("christmas", "eid"), false);
  assert.equal(isProductPromotionAllowedByCalendar("eid", "eid"), true);
  assert.equal(isProductPromotionAllowedByCalendar("black_friday", "christmas"), false);
  assert.equal(isProductPromotionAllowedByCalendar("flash_sale", null), true);
  assert.equal(isProductPromotionAllowedByCalendar("new_arrivals", null), true);
});

test("calendar exposes supported seasonal tabs and fail-closed homepage enforcement", async () => {
  const home = await readFile(new URL("../src/app/HomePageClient.tsx", import.meta.url), "utf8");
  const productsApi = await readFile(new URL("../src/app/api/products/route.ts", import.meta.url), "utf8");
  const sellerCreate = await readFile(new URL("../src/app/api/seller/products/route.ts", import.meta.url), "utf8");
  const sellerEdit = await readFile(new URL("../src/app/api/seller/products/[id]/route.ts", import.meta.url), "utf8");
  const adminApi = await readFile(new URL("../src/app/api/super-admin/featured-promotion-calendar/route.ts", import.meta.url), "utf8");
  const adminUi = await readFile(new URL("../src/app/super-admin/advertising/AdvertisingControlCentre.tsx", import.meta.url), "utf8");
  for (const promotion of FEATURED_SEASONAL_PROMOTIONS) {
    assert.ok(home.includes(promotion.key), `homepage should know the ${promotion.key} tab`);
  }
  assert.match(home, /key === activeFeaturedSeasonalKey/);
  assert.match(productsApi, /isProductPromotionAllowedByCalendar\(rawPromotion\?\.type, activeSeasonalKey\)/);
  assert.match(productsApi, /__promotionActive:[\s\S]*?FEATURED_SEASONAL_PROMOTIONS\.flatMap/);
  assert.match(home, /\{activeFeaturedSeasonalKey === "black-friday" && <button type="button" className="campaign-deal-tile campaign-deal-black-friday"/);
  assert.match(home, /\{activeFeaturedSeasonalKey === "christmas" && <button type="button" className="campaign-deal-tile campaign-deal-christmas"/);
  assert.match(sellerCreate, /isProductPromotionAllowedByCalendar\(promotionType, activeSeasonalKey\)/);
  assert.match(sellerEdit, /isProductPromotionAllowedByCalendar\(type, activeSeasonalKey\)/);
  assert.match(adminApi, /requireRecentMfa: true/);
  assert.match(adminApi, /windows cannot overlap/);
  assert.match(adminApi, /featured_promotion_calendar_updated/);
  assert.match(adminUi, /Featured seasonal promotion calendar/);
});
