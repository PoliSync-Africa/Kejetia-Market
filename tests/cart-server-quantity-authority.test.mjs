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

test("the cart page persists the authoritative snapshot after a successful server read", () => {
  assert.match(cartPage, /The server cart is authoritative after a successful authenticated read/);
  assert.match(cartPage, /createServerCartSnapshot\(remoteItems\)/);
  assert.match(cartPage, /window\.localStorage\.setItem\("kejetia-market-cart",JSON\.stringify\(reconciledLocalCart\)\)/);
  assert.match(cartPage, /If this product is already in the server cart, keep the server quantity/);
  assert.doesNotMatch(cartPage, /Math\.max\(item\.quantity,quantity\)/);
});

test("checkout submits each reconciled cart quantity", () => {
  assert.match(cartPage, /items:validItems\.map\(item=>\(\{productId:item\.productId,quantity:item\.quantity\}\)\)/);
  assert.doesNotMatch(cartPage, /mergedQuantity\s*=\s*Math\.max/);
});
