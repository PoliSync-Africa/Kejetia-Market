import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const read = (path) => readFileSync(new URL(path, import.meta.url), "utf8");
const homepage = read("../src/app/HomePageClient.tsx");
const account = read("../src/app/account/page.tsx");
const signup = read("../src/app/signup/page.tsx");
const mfa = read("../src/app/account/mfa/page.tsx");
const verifyEmail = read("../src/app/verify-email/page.tsx");
const workspace = read("../src/app/workspace/page.tsx");
const cartPage = read("../src/app/cart/page.tsx");
const cartApi = read("../src/app/api/cart/route.ts");
const checkout = read("../src/app/checkout/page.tsx");
const readiness = read("../docs/STORE_FRONTEND_READINESS.md");
const mobile = read("../docs/MOBILE.md");
const pwa = read("../docs/PWA.md");

test("active storefront offers seller contact and saved items, not cart checkout", () => {
  assert.doesNotMatch(homepage, /async function addToCart|void addToCart\(|product-card-add|\/api\/cart|kejetia-market-cart|cartCount|ShoppingCart/);
  assert.doesNotMatch(homepage, /href=\{isAuthenticated \? "\/cart"/);
  assert.match(homepage, /Contact seller to arrange purchase/);
  assert.match(homepage, /saved:"Saved", bag:"Saved"/);
  assert.match(homepage, /saved:"Nneɛma a wɔakora so", bag:"Nneɛma a wɔakora so"/);
  assert.match(homepage, /saved:"Favoris", bag:"Favoris"/);
  assert.doesNotMatch(homepage, /bag:"Cart"|bag:"Kɛntɛn"|bag:"Panier"/);
  assert.match(homepage, /\/\?saved=1/);
});

test("account sign-in no longer syncs guest carts and links to saved items", () => {
  assert.doesNotMatch(account, /syncGuestCart|\/api\/cart|kejetia-market-cart/);
  assert.match(account, /View saved items/);
  assert.match(account, /\/\?saved=1/);
});

test("legacy cart return paths normalize to the wishlist through signup, MFA and email verification", () => {
  assert.match(signup, /requestedReturnToRaw === "\/cart" \? "\/\?saved=1"/);
  assert.match(signup, /requestedReturnTo === "\/cart" \? "\/\?saved=1"/);
  assert.match(mfa, /requestedReturnTo === "\/cart" \? "\/\?saved=1"/);
  assert.match(verifyEmail, /requestedReturnTo === "\/cart"[\s\S]{0,80}"\/\?saved=1"/);
});

test("workspace buyer journey links to saved items instead of cart and checkout", () => {
  assert.doesNotMatch(workspace, /href="\/cart"|Cart & checkout|ShoppingCart/);
  assert.match(workspace, /Saved items/);
  assert.match(workspace, /Contact the seller to agree on payment and delivery/);
});

test("legacy cart API rejects new cart writes while retaining saved-item reads and deletes", () => {
  const post = cartApi.slice(cartApi.indexOf("export async function POST()"), cartApi.indexOf("export async function DELETE"));
  assert.match(post, /status:\s*410/);
  assert.match(post, /contact sellers directly/i);
  assert.doesNotMatch(post, /updateOne|insertOne|readJsonBodyLimited/);
  assert.match(cartApi, /export async function GET\(\)/);
  assert.match(cartApi, /export async function DELETE\(request: Request\)/);
});

test("legacy cart route remains a saved-item list for existing records, without order creation", () => {
  assert.match(cartPage, /SAVED MARKETPLACE ITEMS/);
  assert.match(cartPage, /View details and contact seller/);
  assert.doesNotMatch(cartPage, /fetch\(["\x27`]\/api\/orders/);
  assert.doesNotMatch(cartPage, /Continue to secure payment|Creating order/);
});
test("checkout remains informational and preserves historical order access", () => {
  assert.match(checkout, /arrange your purchase directly with the seller/i);
  assert.match(checkout, /no longer creates buyer orders/i);
  assert.match(checkout, /historical orders/i);
});

test("operational guidance describes direct seller contact rather than a new purchase cart", () => {
  assert.match(readiness, /contact sellers directly/i);
  assert.doesNotMatch(readiness, /guest checkout tracked in its separate draft PR/i);
  assert.match(mobile, /seller phone\/WhatsApp contact links/);
  assert.match(pwa, /saved-item preferences/);
});
