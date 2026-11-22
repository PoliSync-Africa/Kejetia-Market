import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const read = (path) => readFileSync(new URL(path, import.meta.url), "utf8");
const homepage = read("../src/app/HomePageClient.tsx");
const productDetailRoute = read("../src/app/api/products/[id]/route.ts");

test("product detail directs buyers to the seller instead of adding to cart", () => {
  const modalStart = homepage.indexOf("{selectedProduct &&");
  const modalEnd = homepage.indexOf('<section className="trust-strip"', modalStart);
  assert.notEqual(modalStart, -1, "product detail modal should exist");
  assert.notEqual(modalEnd, -1, "product detail modal should have a clear boundary");
  const modal = homepage.slice(modalStart, modalEnd);

  assert.match(modal, /Contact seller to arrange purchase/);
  assert.match(modal, /Call seller/);
  assert.match(modal, /WhatsApp seller/);
  assert.match(modal, /href=\{"tel:" \+ \(vendorContact\?\.phone \?\? ""\)\}/,
    "seller phone links should remain null-safe");
  assert.match(modal, /https:\/\/wa\.me\//);
  assert.doesNotMatch(modal, /addToCart\(detail\.id\)/,
    "product detail must not initiate a cart/checkout action");
  assert.match(modal, /Seller contact details are not available for this listing yet\./,
    "missing seller contact details should be communicated without fabricating contact data");
});

test("direct seller contact comes only from an eligible public seller listing", () => {
  assert.match(productDetailRoute, /status:\s*"active"/);
  assert.match(productDetailRoute, /role:\s*"seller",\s*sellerStatus:\s*"approved"/);
  assert.match(productDetailRoute, /status:\s*"approved",\s*\$or:/);
  assert.match(productDetailRoute, /sellerProfile\.status !== "approved"/);
  assert.match(productDetailRoute, /ALLOWED_BUSINESS_TYPES\.includes/);
  assert.match(productDetailRoute, /vendorSubscription/);
  assert.match(productDetailRoute, /const phone = typeof sellerProfile\.phone/);
  assert.match(productDetailRoute, /const whatsappSameAsPhone = sellerProfile\.whatsappSameAsPhone !== false/);
  assert.match(productDetailRoute, /const whatsappPhone = typeof sellerProfile\.whatsappPhone/);
  assert.match(productDetailRoute, /\(whatsappSameAsPhone \? phone : ""\)/);
  assert.match(productDetailRoute, /"Cache-Control":\s*"no-store"/);
});
