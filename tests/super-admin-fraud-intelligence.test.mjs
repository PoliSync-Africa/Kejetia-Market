import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

const read = (path) => readFile(new URL(path, import.meta.url), "utf8");

test("fraud intelligence data is restricted to Super Admin with recent MFA", async () => {
  const route = await read("../src/app/api/super-admin/fraud-intelligence/route.ts");
  assert.match(route, /getCurrentSuperAdmin\(\{ requireRecentMfa: true \}\)/);
  assert.match(route, /Cache-Control/);
  assert.match(route, /MAX_ORDERS = 1500/);
});

test("fraud intelligence is read-only and includes explainable risk signals", async () => {
  const route = await read("../src/app/api/super-admin/fraud-intelligence/route.ts");
  assert.match(route, /Repeated failed or declined payments/);
  assert.match(route, /Active order dispute/);
  assert.match(route, /Seller payout is on hold/);
  assert.match(route, /Delivery status conflicts with payment status/);
  assert.doesNotMatch(route, /updateOne\(|insertOne\(|deleteOne\(|findOneAndUpdate\(/);
});

test("Super Admin dashboard links to fraud intelligence", async () => {
  const page = await read("../src/app/super-admin/page.tsx");
  assert.match(page, /Fraud Detection Intelligence/);
  assert.match(page, /\/super-admin\/fraud-intelligence/);
});
