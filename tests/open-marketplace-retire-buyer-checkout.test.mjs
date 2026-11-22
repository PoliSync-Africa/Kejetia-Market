import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const read = (path) => readFileSync(new URL(path, import.meta.url), "utf8");

test("new platform-mediated buyer orders are rejected while historical order reads remain", () => {
  const route = read("../src/app/api/orders/route.ts");
  assert.match(route, /export async function GET\(/);
  assert.match(route, /export async function POST\(\)\s*\{[\s\S]*?status:\s*410/);
  assert.match(route, /historical order records/);
  assert.doesNotMatch(route, /collection\("orders"\)\.insertOne/);
  assert.doesNotMatch(route, /collection\("products"\)\.updateOne/);
});

test("buyer checkout page no longer offers platform payment providers", () => {
  const checkout = read("../src/app/checkout/page.tsx");
  assert.match(checkout, /Arrange your purchase directly with the seller/);
  assert.doesNotMatch(checkout, /Pay with Paystack|Pay with Flutterwave|payments\/.*initialize/);
});

test("cart is a saved-item list and cannot create orders", () => {
  const cart = read("../src/app/cart/page.tsx");
  assert.match(cart, /SAVED MARKETPLACE ITEMS/);
  assert.match(cart, /View details and contact seller/);
  assert.doesNotMatch(cart, /fetch\(["'`]\/api\/orders["'`]/);
  assert.doesNotMatch(cart, /Continue to secure payment|Creating order/);
});

test("buyer payment initialization endpoints are retired without changing reconciliation callbacks", () => {
  for (const path of [
    "../src/app/api/payments/paystack/initialize/route.ts",
    "../src/app/api/payments/flutterwave/initialize/route.ts"
  ]) {
    const route = read(path);
    assert.match(route, /status:\s*410/);
    assert.match(route, /Historical payment callbacks\/webhooks remain available/);
    assert.doesNotMatch(route, /transaction\/initialize|api\/v3\/payments/);
  }
});

test("seller subscription payments remain a separate workflow", () => {
  const subscriptionInitialize = read("../src/app/api/seller/subscription/initialize/route.ts");
  const subscriptionVerify = read("../src/app/api/seller/subscription/verify/route.ts");
  assert.match(subscriptionInitialize, /POST|subscription/i);
  assert.match(subscriptionVerify, /POST|subscription/i);
});
