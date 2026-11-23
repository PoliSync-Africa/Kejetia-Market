import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const read = (path) => readFileSync(new URL(path, import.meta.url), "utf8");
const homepage = read("../src/app/HomePageClient.tsx");
const account = read("../src/app/account/page.tsx");
const workspace = read("../src/app/workspace/page.tsx");
const cartPage = read("../src/app/cart/page.tsx");
const checkout = read("../src/app/checkout/page.tsx");

test("active storefront offers seller contact and saved items, not cart checkout", () => {
  assert.doesNotMatch(homepage, /async function addToCart|void addToCart\(|product-card-add|\/api\/cart|kejetia-market-cart|cartCount|ShoppingCart/);
  assert.doesNotMatch(homepage, /href=\{isAuthenticated \? "\/cart"/);
  assert.match(homepage, /Contact seller to arrange purchase/);
  assert.match(homepage, /\/\?saved=1/);
});

test("account sign-in no longer syncs guest carts and links to saved items", () => {
  assert.doesNotMatch(account, /syncGuestCart|\/api\/cart|kejetia-market-cart/);
  assert.match(account, /View saved items/);
  assert.match(account, /\/\?saved=1/);
});

test("workspace buyer journey links to saved items instead of cart and checkout", () => {
  assert.doesNotMatch(workspace, /href="\/cart"|Cart & checkout|ShoppingCart/);
  assert.match(workspace, /Saved items/);
  assert.match(workspace, /Contact the seller to agree on payment and delivery/);
});

test("legacy cart URL redirects to saved items without deleting historical records", () => {
  assert.match(cartPage, /redirect\("\/\?saved=1"\)/);
  assert.doesNotMatch(cartPage, /deleteMany|deleteOne|collection\(/);
});

test("checkout page remains an informational direct-seller transition, with historical orders preserved", () => {
  assert.match(checkout, /arrange your purchase directly with the seller/i);
  assert.match(checkout, /does not create buyer orders|no longer creates buyer orders/i);
  assert.match(checkout, /historical orders/i);
});
