import test from "node:test";
import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
const read = path => readFileSync(new URL(path, import.meta.url), "utf8");
const exists = path => existsSync(new URL(path, import.meta.url));

test("five-step personal ad composer supports photo-first posting, saved drafts and My Ads", () => {
  assert.equal(exists("../src/app/sell/page.tsx"), true);
  const page = read("../src/app/sell/page.tsx");
  const api = read("../src/app/api/listings/route.ts");
  assert.match(page, /const STEPS = \["Photos", "Details", "Price", "Location & contact", "Review"\]/);
  assert.match(page, /STEP \{step\+1\} OF 5/);
  assert.match(page, /Add photos/);
  assert.match(page, /Take photo/);
  assert.match(page, /Ad quality/);
  assert.match(page, /Search your ads/);
  assert.match(page, /Post without a shop/);
  assert.match(page, /Set up a shop/);
  assert.match(page, /intent:"draft"/);
  assert.match(api, /marketplace_listing_drafts/);
  assert.match(api, /body\.intent === "draft"/);
  assert.match(api, /images\.length === 0/);
  assert.match(api, /ageConfirmed = body\.ageConfirmed === true/);
  assert.match(api, /sellerMode: storeName \? "shop" : "personal"/);
  assert.match(api, /status: "pending_review"/);
  assert.match(api, /personal-listing-create:/);
});

test("public catalogue and product details include moderated personal listings safely", () => {
  const catalogue = read("../src/app/api/products/route.ts");
  const details = read("../src/app/api/products/[id]/route.ts");
  const metrics = read("../src/app/api/analytics/listing-event/route.ts");
  const shopPage = read("../src/app/shop/[slug]/page.tsx");
  const productPage = read("../src/app/product/[slug]/page.tsx");
  assert.match(catalogue, /sellerMode: \{ \$in: \["personal", "shop"\] \}/);
  assert.match(catalogue, /disabledAt: null/);
  assert.match(catalogue, /accountGovernance\.status/);
  assert.match(catalogue, /sellerDisplayName/);
  assert.match(details, /product\.sellerMode === "personal" \|\| product\.sellerMode === "shop"/);
  assert.match(details, /product\.sellerPhone/);
  assert.match(details, /product\.sellerWhatsappPhone/);
  assert.match(details, /sellerLocation/);
  assert.match(shopPage, /marketplace_seller_profiles/);
  assert.match(shopPage, /storeSlug/);
  assert.match(shopPage, /status: "active"/);
  assert.match(productPage, /vendorContact\?\.sellerName/);
  assert.match(metrics, /const personalEligible = isPersonalListing && Boolean\(personalOwner\)/);
  assert.match(metrics, /body\.consent !== true/);
});

test("one account can create and retrieve direct deals with ownership checks", () => {
  const api = read("../src/app/api/direct-deals/route.ts");
  const retrieve = read("../src/app/api/direct-deals/retrieve/route.ts");
  const page = read("../src/app/seller/direct-deals/page.tsx");
  assert.match(api, /!\["buyer", "seller"\]\.includes\(user\.role\)/);
  assert.match(api, /role: \{ \$in: \["buyer", "seller"\] \}/);
  assert.match(api, /buyer\._id\.toString\(\) === user\._id\.toString\(\)/);
  assert.match(api, /You cannot record a direct deal with your own account/);
  assert.match(retrieve, /const ownerFilter = \{ \$or: \[\{ buyerId: user\._id \}, \{ sellerId: user\._id \}\] \}/);
  assert.match(page, /KEJETIA MEMBER WORKSPACE/);
  assert.doesNotMatch(page, /Only approved vendors can create and manage direct deals/);
});

test("Sell shortcut does not replace the approved mobile bottom bar", () => {
  const home = read("../src/app/HomePageClient.tsx");
  const nav = read("../src/lib/mobile-navigation.mjs");
  assert.match(home, /sell-header-action/);
  assert.match(home, /returnTo=%2Fsell&authReason=sell/);
  assert.match(home, /<Link href="\/sell" className="button button-primary">\{t\("startSelling"\)\}<\/Link>/);
  assert.match(nav, /label: "Home"/);
  assert.match(nav, /label: "Categories"/);
  assert.match(nav, /label: "Wishlist"/);
  assert.match(nav, /label: "Messages"/);
  assert.match(nav, /label: "Account"/);
  assert.doesNotMatch(nav, /label: "Sell"/);
});
