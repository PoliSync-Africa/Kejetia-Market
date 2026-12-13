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

test("buyer payment initialization is retired while vendor and promotion billing remain separate", () => {
  for (const path of [
    "../src/app/api/payments/paystack/initialize/route.ts",
    "../src/app/api/payments/flutterwave/initialize/route.ts"
  ]) {
    const route = read(path);
    assert.match(route, /status:\s*410/);
    assert.ok(route.includes("callbacks/webhooks remain available"));
    assert.doesNotMatch(route, /transaction\/initialize|api\/v3\/payments/);
  }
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
