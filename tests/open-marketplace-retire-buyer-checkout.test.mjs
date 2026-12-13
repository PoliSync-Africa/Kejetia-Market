import test from "node:test";
import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";

const read = (path) => readFileSync(new URL(path, import.meta.url), "utf8");
const exists = (path) => existsSync(new URL(path, import.meta.url));

test("buyer cart and checkout routes are deleted instead of retained as informational pages", () => {
  for (const path of [
    "../src/app/cart",
    "../src/app/api/cart",
    "../src/app/checkout"
  ]) assert.equal(exists(path), false, `${path} should be removed`);
});

test("new platform-mediated buyer orders are rejected while historical order reads remain", () => {
  const route = read("../src/app/api/orders/route.ts");
  assert.match(route, /export async function GET\(/);
  assert.match(route, /export async function POST\(\)\s*\{[\s\S]*?status:\s*410/);
  assert.doesNotMatch(route, /collection\("orders"\)\.insertOne/);
  assert.doesNotMatch(route, /collection\("products"\)\.updateOne/);
});

test("buyer payment initialization routes are deleted while vendor and promotion billing remain separate", () => {
  assert.equal(exists("../src/app/api/payments/paystack/initialize/route.ts"), false);
  assert.equal(exists("../src/app/api/payments/flutterwave/initialize/route.ts"), false);
  assert.equal(exists("../src/app/api/seller/subscription/initialize/route.ts"), true);
  assert.equal(exists("../src/app/api/advertising/payments/initialize/route.ts"), true);
});

test("advertising payment callback remains available outside the deleted buyer checkout route", () => {
  const callback = read("../src/app/advertise/payment/callback/page.tsx");
  const initialize = read("../src/app/api/advertising/payments/initialize/route.ts");
  assert.match(initialize, /\/advertise\/payment\/callback/);
  assert.match(callback, /\/api\/advertising\/payments\/verify/);
  assert.doesNotMatch(callback, /\/api\/payments\/(?:paystack|flutterwave)\/verify|orderId|trackMarketplaceEvent/);
});
