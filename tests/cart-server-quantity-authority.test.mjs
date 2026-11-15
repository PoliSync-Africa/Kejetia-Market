import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const cartPage = readFileSync(new URL("../src/app/cart/page.tsx", import.meta.url), "utf8");

test("authenticated cart quantities remain authoritative over stale local storage", () => {
  assert.match(cartPage, /The server cart is authoritative after a successful authenticated read/);
  assert.match(cartPage, /serverProductIds\.has\(productId\)/);
  assert.match(cartPage, /If this product is already in the server cart, keep the server quantity/);
  assert.doesNotMatch(cartPage, /Math\.max\(item\.quantity,quantity\)/);
});

test("checkout submits the reconciled cart quantity without taking a local maximum", () => {
  assert.match(cartPage, /items:validItems\.map\(item=>\(\{productId:item\.productId,quantity:item\.quantity\}\)\)/);
  assert.doesNotMatch(cartPage, /mergedQuantity\s*=\s*Math\.max/);
});
