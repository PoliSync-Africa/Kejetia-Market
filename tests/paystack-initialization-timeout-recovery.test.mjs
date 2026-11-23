import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const read = (path) => readFileSync(new URL(path, import.meta.url), "utf8");
const initialize = read("../src/app/api/payments/paystack/initialize/route.ts");
const verify = read("../src/app/api/payments/paystack/verify/route.ts");
const webhook = read("../src/app/api/payments/paystack/webhook/route.ts");

test("new Paystack checkout initialization is blocked without touching historical references", () => {
  assert.match(initialize, /status:\s*410/);
  assert.match(initialize, /Contact the seller directly/i);
  assert.doesNotMatch(initialize, /transaction\/initialize|\$unset|collection\("orders"\)\.updateOne/);
});

test("historical Paystack payment verification and webhooks remain available for reconciliation", () => {
  assert.match(verify, /transaction\/verify/);
  assert.match(verify, /String\(data\.reference\)\s*!==\s*reference/);
  assert.match(webhook, /String\(data\.reference\)\s*!==\s*reference/);
  assert.match(webhook, /verifyPaystackSignature/);
});
