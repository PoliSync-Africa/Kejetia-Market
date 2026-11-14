import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const read = (path) => readFileSync(new URL(path, import.meta.url), "utf8");

test("public catalogue restricts listings to active products from approved seller accounts", () => {
  const route = read("../src/app/api/products/route.ts");
  assert.match(route, /status:\s*"active"/);
  assert.match(route, /from: "users"/);
  assert.match(route, /\$eq: \["\$role", "seller"\]/);
  assert.match(route, /\$eq: \["\$sellerStatus", "approved"\]/);
  assert.match(route, /const sellerEligibilityStages: Record<string, unknown>\[\] = \[/);
  assert.match(route, /\$lookup:\s*\{/);
  assert.match(route, /\$match:\s*\{\s*\$expr:\s*\{\s*\$gt:/);
  assert.doesNotMatch(route, /baseFilter\.sellerId\s*=\s*\{\s*\$in:/);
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
  assert.match(route, /ALLOWED_BUSINESS_TYPES\.includes/);
  assert.match(route, /if \(!sellerUser \|\| !sellerProfile \|\| !ALLOWED_BUSINESS_TYPES\.includes/);
  assert.match(route, /status: 404/);
});


test("AI image search restricts listings to active products from approved sellers", () => {
  const route = read("../src/app/api/products/image-search/route.ts");
  assert.match(route, /from: "users"/);
  assert.match(route, /\$eq: \["\$role", "seller"\]/);
  assert.match(route, /\$eq: \["\$sellerStatus", "approved"\]/);
  assert.match(route, /\.aggregate\(\[/);
  assert.doesNotMatch(route, /find\(\{ status: "active", sellerId:/);
});

test("display accessibility preview does not fabricate a product, rating, or price", () => {
  const page = read("../src/app/settings/display-accessibility/page.tsx");
  assert.doesNotMatch(page, /Everyday backpack|4\.8 \(320\)|GH₵ 249\.00/);
  assert.match(page, /Real product cards will appear here once approved sellers publish listings/);
});
