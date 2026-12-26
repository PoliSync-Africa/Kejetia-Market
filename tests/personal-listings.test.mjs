import test from "node:test";
import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
const read = path => readFileSync(new URL(path, import.meta.url), "utf8");
const exists = path => existsSync(new URL(path, import.meta.url));

test("one-account Sell route and API exist without requiring a separate vendor login", () => {
  assert.equal(exists("../src/app/sell/page.tsx"), true);
  const page = read("../src/app/sell/page.tsx");
  const api = read("../src/app/api/listings/route.ts");
  assert.match(page, //api/auth/me/);
  assert.match(page, /Post an ad/);
  assert.match(page, /Set up a shop (optional)/);
  assert.match(page, /Call number/);
  assert.match(page, /WhatsApp number (optional)/);
  assert.match(page, /Your listings/);
  assert.match(api, /user.role === "seller" && user.sellerStatus === "approved"/);
  assert.match(api, /sellerMode: storeName ? "shop" : "personal"/);
  assert.match(api, /status: "pending_review"/);
  assert.match(api, /personal-listing-create:/);
});

test("public catalogue includes moderated personal listings only for eligible account owners", () => {
  const catalogue = read("../src/app/api/products/route.ts");
  const details = read("../src/app/api/products/[id]/route.ts");
  assert.match(catalogue, /sellerMode: { \$in: ["personal", "shop"] }/);
  assert.match(catalogue, /disabledAt: { \$exists: false }/);
  assert.match(catalogue, /accountGovernance.status/);
  assert.match(catalogue, /sellerDisplayName/);
  assert.match(details, /product.sellerMode === "personal" \|\| product.sellerMode === "shop"/);
  assert.match(details, /product.sellerPhone/);
  assert.match(details, /product.sellerWhatsappPhone/);
  assert.match(details, /sellerLocation/);
});

test("the approved mobile bottom bar remains unchanged and the Sell CTA opens the quick flow", () => {
  const home = read("../src/app/HomePageClient.tsx");
  const nav = read("../src/lib/mobile-navigation.mjs");
  assert.match(home, /href={isAuthenticated ? "\/sell" : "\/account?returnTo=%2Fsell&authReason=sell"}/);
  assert.match(home, /<Link href="\/sell" className="button button-primary">\{t("startSelling")\}<\/Link>/);
  assert.deepEqual(nav.MOBILE_DESTINATIONS.map(item => item.label), ["Home", "Categories", "Wishlist", "Messages", "Account"]);
});
