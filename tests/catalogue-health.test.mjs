import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const read = (path) => readFileSync(new URL(path, import.meta.url), "utf8");

test("public catalogue restricts listings to active products from approved seller accounts", () => {
  const route = read("../src/app/api/products/route.ts");
  assert.match(route, /status:\s*"active"/);
  assert.match(route, /role:\s*"seller",\s*sellerStatus:\s*"approved"/);
  assert.match(route, /baseFilter\.sellerId\s*=\s*\{\s*\$in:\s*approvedSellerIds\s*\}/);
  assert.match(route, /if \(!approvedSellerIds\.length\)/);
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
  assert.match(route, /role:\s*"seller",\s*sellerStatus:\s*"approved"/);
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
  assert.match(route, /sellerId: \{ \$in: approvedSellerIds \}/);
  assert.doesNotMatch(route, /find\(\{ status: "active", \$or: clauses \}\)/);
});

test("display accessibility preview does not fabricate a product, rating, or price", () => {
  const page = read("../src/app/settings/display-accessibility/page.tsx");
  assert.doesNotMatch(page, /Everyday backpack|4\.8 \(320\)|GH₵ 249\.00/);
  assert.match(page, /Real product cards will appear here once approved sellers publish listings/);
});

test("featured collections are queried independently from shopper filters and pagination", () => {
  const page = read("../src/app/HomePageClient.tsx");
  assert.match(page, /new URLSearchParams\(\{ spotlight: spotlightCollection, limit: "12", offset: "0" \}\)/);
  assert.match(page, /if \(spotlightCollection === "featured"\) return filtered;\s*return spotlightProducts;/);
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


test("direct product contact requires an active or trial subscription and respects separate WhatsApp settings", () => {
  const route = read("../src/app/api/products/[id]/route.ts");
  assert.match(route, /const subscription = sellerProfile\.vendorSubscription/);
  assert.match(route, /!periodEnd \|\| periodEnd <= new Date\(\) \|\| !\["trial", "active"\]\.includes\(String\(subscription\?\.status \|\| ""\)\)/);
  assert.match(route, /const whatsappSameAsPhone = sellerProfile\.whatsappSameAsPhone !== false/);
  assert.match(route, /: \(whatsappSameAsPhone \? phone : ""\)/);
  assert.match(route, /vendorContact: \{ phone, whatsappPhone, whatsappSameAsPhone \}/);
});

test("direct product details fail closed when seller profile or user is not approved and eligible", () => {
  const route = read("../src/app/api/products/[id]/route.ts");
  assert.match(route, /status: "approved", \$or:/);
  assert.match(route, /role: "seller", sellerStatus: "approved"/);
  assert.match(route, /!sellerUser \|\| !sellerProfile \|\| sellerProfile\.status !== "approved" \|\| !ALLOWED_BUSINESS_TYPES\.includes/);
  assert.match(route, /return NextResponse\.json\(\{ error: "Product not found\." \}, \{ status: 404 \}\)/);
});
