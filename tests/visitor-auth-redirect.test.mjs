import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const read = (path) => readFileSync(new URL(path, import.meta.url), "utf8");
const homepage = read("../src/app/HomePageClient.tsx");
const account = read("../src/app/account/page.tsx");
const cart = read("../src/app/cart/page.tsx");
const orders = read("../src/app/orders/page.tsx");
const checkout = read("../src/app/checkout/page.tsx");
const signup = read("../src/app/signup/page.tsx");

test("sensitive homepage actions preserve destination and contextual sign-in reason", () => {
  assert.match(homepage, /returnTo=%2F%3Fnotifications%3D1&authReason=notifications/);
  assert.match(homepage, /returnTo=%2F%3Fsaved%3D1&authReason=saved/);
  assert.match(homepage, /returnTo=%2Faccount%3Fsection%3Dprofile&authReason=profile/);
  assert.match(homepage, /if \(!isAuthenticated\) \{\s*window\.location\.assign\("\/account\?returnTo=%2F%3Fsaved%3D1&authReason=saved"\)/);
});

test("sign-in page shows contextual guidance only for recognized protected actions", () => {
  for (const reason of ["orders", "notifications", "saved", "profile"]) assert.ok(account.includes(`${reason}: "Sign in to`));
  assert.match(account, /checkout: "Kejetia no longer provides checkout for new marketplace purchases/);
  assert.match(account, /cart: "Your saved items are available in the marketplace wishlist\."/);
  assert.match(account, /redirectNotice && !user/);
  assert.match(account, /signupContinuation \|\| "\/signup"/);
});

test("cart and order history require sign-in while checkout now provides public marketplace guidance", () => {
  assert.match(cart, /returnTo=%2Fcart&authReason=cart/);
  assert.match(orders, /returnTo=%2Forders&authReason=orders/);
  assert.match(checkout, /Arrange your purchase directly with the seller/);
  assert.doesNotMatch(checkout, /authReason=checkout|fetch\("\/api\/auth\/me"/);
});
test("signup only returns to an allowlisted destination", () => {
  assert.match(signup, /requestedReturnToRaw === "\/cart" \? "\/\?saved=1"/);
  assert.match(signup, /normalizedReturnTo = requestedReturnTo === "\/cart" \? "\/\?saved=1"/);
  assert.match(signup, /checkout.*orderId/);
});
