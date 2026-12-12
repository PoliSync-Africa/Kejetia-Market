import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const read = (path) => readFileSync(new URL(path, import.meta.url), "utf8");
const catalogue = read("../src/app/api/products/route.ts");
const home = read("../src/app/HomePageClient.tsx");
const cart = read("../src/app/api/cart/route.ts");

test("the in-stock catalogue filter requires a numeric positive stock value", () => {
  assert.match(catalogue, /stockStatus === "in-stock"/);
  assert.match(catalogue, /\$and: \[\{ \$isNumber: "\$stock" \}, \{ \$gt: \["\$stock", 0\] \}\]/);
  assert.doesNotMatch(catalogue, /\$not: \[\{ \$isNumber: "\$stock" \}\]/);
  assert.match(home, /stockStatus === "in-stock" \? typeof stock === "number" && Number\.isFinite\(stock\) && stock > 0/);
});

test("unknown stock is not reported as sold out, and legacy cart writes are disabled", () => {
  assert.match(home, /Check availability with vendor/);
  assert.match(cart, /export async function POST\(\)/);
  assert.match(cart, /status: 410/);
  assert.doesNotMatch(cart, /!Number\.isSafeInteger\(product\.stock\) \|\| product\.stock < 0 \|\| product\.stock < quantity/);
});

test("catalogue integration test covers a product whose stock field is missing", () => {
  const integration = read("../tests/catalogue-filtering.integration.test.mjs");
  assert.match(integration, /delete acmeUnknownStock\.stock/);
  // Assert the actual integration expectations rather than human-readable assertion
  // messages, which may be reworded without changing the tested stock behaviour.
  assert.match(integration, /assert\.deepEqual\(inStock\.payload\.items\.map\(\(item\) => item\.name\)\.sort\(\),\s*\["Acme Flash Sale Jacket", "Classic Acme Tee"\]\.sort\(\),/);
  assert.match(integration, /assert\.equal\(soldOut\.payload\.items\[0\]\.name, "Globex Desk Chair"(?:,|\))/);
});
