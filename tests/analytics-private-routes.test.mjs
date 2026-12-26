import test from "node:test";
import assert from "node:assert/strict";
import { normalizeAnalyticsPublicPath } from "../src/lib/analytics-path-policy.ts";

test("private one-to-one messaging routes are excluded from marketplace analytics", () => {
  assert.equal(normalizeAnalyticsPublicPath("/messages"), null);
  assert.equal(normalizeAnalyticsPublicPath("/messages/thread-123"), null);
  assert.equal(normalizeAnalyticsPublicPath("/MESSAGES/thread-123"), null);
  assert.equal(normalizeAnalyticsPublicPath("/products/coffee"), "/products/coffee");
});
