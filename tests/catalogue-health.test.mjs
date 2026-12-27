import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const read = (path) => readFileSync(new URL(path, import.meta.url), "utf8");

test("public catalogue restricts active listings to approved vendors and eligible personal accounts", () => {
  const route = read("../src/app/api/products/route.ts");
  assert.match(route, /status:\s*"active"/);
  assert.match(route, /role:\s*\{\s*\$in:\s*\["buyer",\s*"seller"\]\s*\},\s*sellerStatus:\s*"approved"/);
  assert.match(route, /sellerMode: \{ \$in: \["personal", "shop"\] \}/);
  assert.match(route, /const eligibleSellerIds = \[\.\.\.new Set\(\[\.\.\.approvedSellerIds, \.\.\.personalSellerIds\]\)\]/);
  assert.match(route, /baseFilter\.sellerId = \{ \$in: eligibleSellerIds \}/);
  assert.match(route, /if \(!eligibleSellerIds\.length\)/);
});

test("catalogue never serves preview products and fails closed without MongoDB", () => {
  const route = read("../src/app/api/products/route.ts");
  assert.match(route, /if \(!process\.env\.MONGODB_URI\)/);
  assert.match(route, /status: 503/);
  assert.match(route, /const responsePayload: Record<string, unknown> = \{/);
  assert.match(route, /items: enrichedItems/);
  assert.match(route, /source: "database"/);
  assert.match(route, /configured: true/);
  assert.doesNotMatch(route, /previewProducts|fallbackProducts|catalogue-preview|source: "preview"|demoCount/);
  assert.match(route, /Catalogue is temporarily unavailable/);
});

test("health endpoint performs a read-only MongoDB ping and returns degraded status on failure", () => {
  const route = read("../src/app/api/health/route.ts");
  assert.match(route, /getDatabase\(\)/);
  assert.match(route, /command\(\{ ping: 1 \}\)/);
  assert.match(route, /checks: \{ database: "reachable" \}/);
  assert.match(route, /checks: \{ database: "unreachable" \}/);
  assert.match(route, /status: "degraded"/);
  assert.match(route, /status: 503/);
});

test("public health endpoint does not disclose provider or authentication configuration", () => {
  const route = read("../src/app/api/health/route.ts");
  assert.doesNotMatch(route, /PAYSTACK_SECRET_KEY|AUTH_SECRET|paymentProviderConfigured|authenticationConfigured|configuration:\s*\{/);
  assert.match(route, /checks: \{ database: "reachable" \}/);
});

test("direct product details enforce approved seller and business-type eligibility", () => {
  const route = read("../src/app/api/products/[id]/route.ts");
  assert.match(route, /role:\s*\{\s*\$in:\s*\["buyer",\s*"seller"\]\s*\},\s*sellerStatus:\s*"approved"/);
  assert.match(route, /status:\s*"approved",\s*\$or:/);
  assert.match(route, /sellerProfile\.status !== "approved"/);
  assert.match(route, /ALLOWED_BUSINESS_TYPES\.includes/);
  assert.match(route, /if \(!sellerUser \|\| !sellerProfile \|\| sellerProfile\.status !== "approved"/);
  assert.match(route, /status: 404/);
});

test("AI image search restricts listings to active products from approved sellers", () => {
  const route = read("../src/app/api/products/image-search/route.ts");
  assert.match(route, /import \{ ObjectId \} from "mongodb"/);
  assert.match(route, /role: "seller", sellerStatus: "approved"/);
  assert.match(route, /userId: \{ \$in: candidateObjectIds \}/);
  assert.match(route, /userId: \{ \$in: candidateSellerIds \}/, "supports legacy string userId values as well as ObjectId values");
  assert.match(route, /status: "approved"/);
  assert.match(route, /candidateProducts\s*\.filter\(item => approvedSellerIdSet\.has\(String\(item\.sellerId\)\)\)/);
  assert.doesNotMatch(route, /const profiles = await db\.collection\("seller_profiles"\)\.find\(\s*\{ businessType:/);
  assert.match(route, /import \{ calculateProductPricing(?:, getPromotionLabel)? \} from "@\/lib\/product-pricing"/);
  assert.match(route, /import \{ toPublicProduct \} from "@\/lib\/public-product"/);
  assert.doesNotMatch(route, /found\.map\(item\s*=>\s*\(\{\s*\.\.\.item/);
  assert.match(route, /toPublicProduct\(\{\s*\.\.\.item,/);
  assert.doesNotMatch(route, /return\s*\{\s*\.\.\.item/);
  const publicProduct = read("../src/lib/public-product.ts");
  assert.doesNotMatch(publicProduct, /^\s*"sku",?$/m);
});

test("display accessibility preview does not fabricate a product, rating, or price", () => {
  const page = read("../src/app/settings/display-accessibility/page.tsx");
  assert.doesNotMatch(page, /Everyday backpack|4\.8 \(320\)|GH₵ 249\.00/);
  assert.match(page, /Real product cards will appear here once approved sellers publish listings/);
});

test("featured collections are queried independently from shopper filters and pagination", () => {
  const page = read("../src/app/HomePageClient.tsx");
  assert.match(page, /new URLSearchParams\(\{ spotlight: spotlightCollection, limit: "12", offset: "0" \}\)/);
  assert.match(page, /if \(spotlightCollection !== "featured"\) return spotlightProducts;/);
  // Featured keeps the server-filtered catalogue; only its order follows the shopper's saved and viewed products.
  assert.match(page, /return rankProductsByPreference\(filtered, shopperPreferences,/);
  assert.doesNotMatch(page, /return filtered\.filter\(product => matchingIds\.has\(product\.id\)\)/);
  assert.match(page, /featured: item\.featured === true/);
  assert.match(page, /spotlightCollection === "featured" && product\.featured === true/);
  assert.match(page, /const activeCollectionStatus = spotlightCollection === "featured" \? catalogueStatus : spotlightStatus/);
  assert.match(page, /const activeCollectionHasMore = spotlightCollection === "featured" \? catalogueHasMore : spotlightHasMore/);
  assert.match(page, /async function loadMoreSpotlightProducts\(\)/);
  assert.match(page, /setSpotlightStatus\("error"\)/);
  assert.match(page, /setSpotlightRefreshVersion\(current => current \+ 1\)/);
});

test("featured collection ranking and filters run server-side before catalogue pagination", () => {
  const route = read("../src/app/api/products/route.ts");
  assert.match(route, /const allowedSpotlights = \[/);
  assert.match(route, /spotlight === "top-rated"/);
  assert.match(route, /spotlight === "new-arrivals"/);
  assert.match(route, /spotlight === "best-deals"/);
  assert.match(route, /spotlight === "popular-picks"/);
  assert.match(route, /advancedConditions\.push\(\{ __promotionActive: true, "promotion\.type": \{ \$in: types \} \}\)/);
  assert.match(route, /pipeline\.push\(\{\s*\$facet:\s*\{/);
  assert.match(route, /items:\s*\[\{ \$sort: sortStage \}, \{ \$skip: offset \}, \{ \$limit: limit \+ 1 \}\]/);
});


test("direct product contact uses listing details for personal ads and respects optional shop WhatsApp settings", () => {
  const route = read("../src/app/api/products/[id]/route.ts");
  assert.match(route, /if \(product\.sellerMode === "personal" \|\| product\.sellerMode === "shop"\)/);
  assert.match(route, /product\.sellerPhone[\s\S]*owner\.phone/);
  assert.match(route, /product\.sellerWhatsappPhone/);
  assert.match(route, /product\.sellerMode === "personal"\s*\?/);
  assert.match(route, /owner\.whatsappPhone/);
  assert.match(route, /const whatsappSameAsPhone = sellerProfile\.whatsappSameAsPhone !== false/);
  assert.match(route, /shopWhatsapp: publicShop \? \(whatsappSameAsPhone \?/);
  assert.match(route, /personalWhatsapp: product\.sellerWhatsappPhone \|\| sellerUser\.whatsappPhone/);
  assert.match(route, /vendorContact: \{ phone: display\.phone, whatsappPhone: display\.whatsappPhone/);
});
