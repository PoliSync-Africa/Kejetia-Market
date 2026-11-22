import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { createServerCartSnapshot } from "../src/lib/cart-reconciliation.mjs";

const cartPage = readFileSync(new URL("../src/app/cart/page.tsx", import.meta.url), "utf8");

test("server quantities replace stale local quantities in the persisted snapshot", () => {
  const serverItems = [
    { productId: "product-a", quantity: 2 },
    { productId: "product-b", quantity: 5 },
  ];
  const staleLocalCart = { "product-a": 7, "product-b": 1, "local-only-product": 4 };

  const snapshot = createServerCartSnapshot(serverItems);

  assert.deepEqual(snapshot, { "product-a": 2, "product-b": 5 });
  assert.notEqual(snapshot["product-a"], staleLocalCart["product-a"]);
  assert.notEqual(snapshot["product-b"], staleLocalCart["product-b"]);
  assert.equal(Object.hasOwn(snapshot, "local-only-product"), false);
});

test("a successfully loaded empty server cart clears stale local products", () => {
  assert.deepEqual(createServerCartSnapshot([]), {});
});

test("invalid server cart quantities are excluded from the local snapshot", () => {
  assert.deepEqual(
    createServerCartSnapshot([
      { productId: "valid", quantity: 3 },
      { productId: "zero", quantity: 0 },
      { productId: "negative", quantity: -2 },
      { productId: "fractional", quantity: 1.5 },
      { productId: "", quantity: 4 },
    ]),
    { valid: 3 },
  );
});

test("cart page displays the authenticated server cart snapshot", () => {
  assert.match(cartPage, /fetch\("\/api\/cart", \{ cache: "no-store", credentials: "same-origin" \}\)/);
  assert.match(cartPage, /setItems\(payload\.items as CartItem\[\]\)/);
  assert.match(cartPage, /saved items could not be loaded/);
  assert.doesNotMatch(cartPage, /window\.localStorage\.setItem\("kejetia-market-cart"/);
});
test("cart no longer submits orders and instead directs buyers to seller contact", () => {
  assert.match(cartPage, /View details and contact seller/);
  assert.match(cartPage, /contact seller/i);
  assert.doesNotMatch(cartPage, /fetch\(["'`]\/api\/orders/);
  assert.doesNotMatch(cartPage, /Continue to secure payment|Creating order/);
});
