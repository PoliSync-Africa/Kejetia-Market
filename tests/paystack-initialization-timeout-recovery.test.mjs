import test from "node:test";
import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";

const read = (path) => readFileSync(new URL(path, import.meta.url), "utf8");
const verify = read("../src/app/api/payments/paystack/verify/route.ts");
const webhook = read("../src/app/api/payments/paystack/webhook/route.ts");

test("new Paystack buyer purchase initialization route is removed", () => {
  assert.equal(existsSync(new URL("../src/app/api/payments/paystack/initialize/route.ts", import.meta.url)), false);
});

test("historical Paystack payment verification and webhooks remain available for reconciliation", () => {
  assert.match(verify, /transaction\/verify/);
  assert.match(verify, /String\(data\.reference\)\s*!==\s*reference/);
  assert.match(webhook, /String\(data\.reference\)\s*!==\s*reference/);
  assert.match(webhook, /verifyPaystackSignature/);
});
