import test from "node:test";
import assert from "node:assert/strict";
import { existsSync } from "node:fs";

test("Paystack buyer purchase initialization route is removed for the open marketplace", () => {
  assert.equal(existsSync(new URL("../src/app/api/payments/paystack/initialize/route.ts", import.meta.url)), false);
});
