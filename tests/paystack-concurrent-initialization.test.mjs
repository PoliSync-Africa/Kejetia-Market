import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const route = readFileSync(
  new URL("../src/app/api/payments/paystack/initialize/route.ts", import.meta.url),
  "utf8"
);

test("Paystack buyer checkout initialization is retired for the open marketplace", () => {
  assert.match(route, /export async function POST\(\)/);
  assert.match(route, /status:\s*410/);
  assert.match(route, /Contact the seller directly/i);
  assert.doesNotMatch(route, /transaction\/initialize|collection\("orders"\)\.updateOne/);
});
