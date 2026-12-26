import test from "node:test";
import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";

const read = (path) => readFileSync(new URL(path, import.meta.url), "utf8");
const exists = (path) => existsSync(new URL(path, import.meta.url));
const homepage = read("../src/app/HomePageClient.tsx");
const account = read("../src/app/account/page.tsx");
const signup = read("../src/app/signup/page.tsx");
const mfa = read("../src/app/account/mfa/page.tsx");
const verifyEmail = read("../src/app/verify-email/page.tsx");
const workspace = read("../src/app/workspace/page.tsx");

test("cart and checkout pages, APIs, and cart-only helpers are removed", () => {
  for (const path of [
    "../src/app/cart/page.tsx",
    "../src/app/cart/layout.tsx",
    "../src/app/api/cart/route.ts",
    "../src/app/checkout/page.tsx",
    "../src/app/checkout/callback/page.tsx",
    "../src/lib/cart-reconciliation.mjs",
    "../src/lib/cart-reconciliation.d.mts"
  ]) assert.equal(exists(path), false, `${path} should not exist in the open marketplace`);
});

test("active storefront provides direct seller contact and saved items, not cart actions", () => {
  assert.doesNotMatch(homepage, /async function addToCart|void addToCart\(|product-card-add|\/api\/cart|kejetia-market-cart|cartCount|ShoppingCart|href=\{isAuthenticated \? "\/cart"/);
  assert.match(homepage, /Contact seller to arrange purchase/);
  assert.match(homepage, /t\("contactSellerHeading"\)/);
  assert.match(homepage, /t\("callSeller"\)/);
  assert.match(homepage, /t\("whatsappSeller"\)/);
  assert.match(homepage, /t\("messageSeller"\)/);
  assert.match(homepage, /\/\?saved=1/);
  assert.doesNotMatch(homepage, /bag:"Cart"|bag:"Kɛntɛn"|bag:"Panier"/);
  assert.doesNotMatch(homepage, /"addToCart"|"viewCart"|"inCart"|"cart":"Cart"|"cart":"Kɛntɛn"|"cart":"Panier"/, "legacy cart UI translations must be removed");
  assert.doesNotMatch(homepage, /Convenient checkout|Details at checkout|shown at checkout|Paiement pratique|Détails au paiement/, "storefront must describe direct vendor arrangements, not checkout");
  assert.match(homepage, /Contact vendors directly/);
  assert.match(homepage, /Confirm delivery arrangements and any fees directly with the vendor/);
});

test("authentication continuations no longer preserve cart or checkout destinations", () => {
  for (const source of [signup, mfa, verifyEmail, account]) {
    assert.doesNotMatch(source, /\/cart|\/checkout\?orderId/);
  }
  assert.doesNotMatch(signup, /"cart", "checkout"/);
  assert.match(account, /View saved items/);
});

test("workspace buyer journey links to saved items and seller contact", () => {
  assert.doesNotMatch(workspace, /href="\/cart"|Cart & checkout|ShoppingCart|\/checkout/);
  assert.match(workspace, /Saved items/);
  assert.match(workspace, /Message vendors and agree on payment and delivery directly/);
  assert.match(workspace, /href: "\/messages"/);
});

test("platform-mediated buyer orders are disabled while historical order reads remain", () => {
  const route = read("../src/app/api/orders/route.ts");
  assert.match(route, /export async function GET\(/);
  assert.match(route, /export async function POST\(\)\s*\{[\s\S]*?status:\s*410/);
  assert.doesNotMatch(route, /collection\("orders"\)\.insertOne/);
});

test("promotional and vendor subscription payments remain separate from marketplace purchases", () => {
  for (const path of [
    "../src/app/api/seller/subscription/initialize/route.ts",
    "../src/app/api/advertising/payments/initialize/route.ts"
  ]) assert.equal(exists(path), true);
});
