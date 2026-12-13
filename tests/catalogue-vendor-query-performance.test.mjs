import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const route = readFileSync(new URL("../src/app/api/products/route.ts", import.meta.url), "utf8");

test("catalogue query filters expired and inactive vendor subscriptions in MongoDB", () => {
  assert.match(route, /"vendorSubscription\.currentPeriodEndAt":\s*\{\s*\$gt:\s*catalogueNow\s*\}/);
  assert.match(route, /"vendorSubscription\.status":\s*\{\s*\$in:\s*\["trial",\s*"active"\]\s*\}/);
  assert.match(route, /const profiles = await db\.collection\("seller_profiles"\)\.find\(/);
  assert.doesNotMatch(route, /\.toArray\(\)\)\.filter\(\(profile\) =>\s*\{\s*const subscription = profile\.vendorSubscription/);
});
