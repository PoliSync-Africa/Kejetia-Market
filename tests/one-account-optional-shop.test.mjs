import test from "node:test";
import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";

const read = (path) => readFileSync(new URL(path, import.meta.url), "utf8");

test("signed-in members can manage their own listings without a seller-role gate", () => {
  const productsApi = read("../src/app/api/seller/products/route.ts");
  const productApi = read("../src/app/api/seller/products/[id]/route.ts");
  const directDealsApi = read("../src/app/api/direct-deals/route.ts");
  const analyticsApi = read("../src/app/api/seller/analytics/route.ts");
  const leadsApi = read("../src/app/api/seller/analytics/leads/route.ts");

  assert.doesNotMatch(productsApi, /user\.role !== "seller"/);
  assert.doesNotMatch(productApi, /user\.role !== "seller"/);
  assert.match(productsApi, /ensurePersonalSellerProfile/);
  assert.doesNotMatch(directDealsApi, /user\.role !== "seller" \|\| user\.sellerStatus !== "approved"/);
  assert.doesNotMatch(analyticsApi, /user\.role !== "seller" \|\| user\.sellerStatus !== "approved"/);
  assert.doesNotMatch(leadsApi, /user\.role !== "seller" \|\| user\.sellerStatus !== "approved"/);
});

test("personal listing contact details fall back without merging phone and WhatsApp", () => {
  const productsApi = read("../src/app/api/products/route.ts");
  const productApi = read("../src/lib/public-product-page.ts");
  const displayPath = new URL("../src/lib/vendor-listing-display.ts", import.meta.url);
  assert.ok(existsSync(displayPath), "the shared personal/shop display fallback helper must exist");
  const displayHelper = readFileSync(displayPath, "utf8");

  assert.match(displayHelper, /shopName/);
  assert.match(displayHelper, /displayName|firstName/);
  assert.match(displayHelper, /shopPhone/);
  assert.match(displayHelper, /shopWhatsapp/);
  assert.match(displayHelper, /listingRegion/);
  assert.match(displayHelper, /listingTown/);
  assert.match(productsApi, /resolveVendorListingDisplay/);
  assert.match(productApi, /resolveVendorListingDisplay/);
  assert.match(displayHelper, /Deliberately do not fall back to phone/);
});

test("seller onboarding is one-screen optional shop setup with a skip path", () => {
  const onboarding = read("../src/app/seller/onboarding/page.tsx");
  assert.doesNotMatch(onboarding, /const STEPS = \[/);
  assert.match(onboarding, /Post without a shop/);
  assert.match(onboarding, /Set up a shop \(optional\)/);
  assert.doesNotMatch(onboarding, /Payout Setup|Passport-size photo|Ghana Card front|Ghana Card back/);
  assert.match(onboarding, /shopName/);
  assert.match(onboarding, /shopPhone/);
  assert.match(onboarding, /shopWhatsapp/);
});

test("Vendor Centre is available to signed-in personal sellers without changing approved-shop status", () => {
  const page = read("../src/app/seller/page.tsx");
  assert.doesNotMatch(page, /window\.location\.replace\("\/seller\/onboarding"\)/);
  assert.match(page, /canManageListings/);
  assert.match(page, /sellerStatus === "approved"/);
});
