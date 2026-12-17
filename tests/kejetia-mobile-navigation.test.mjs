import test from "node:test";
import assert from "node:assert/strict";
import { MOBILE_DESTINATIONS, isMobileDestinationActive, nextMobileSlide } from "../src/lib/mobile-navigation.mjs";
test("mobile has exactly the five approved destinations", () => {
  assert.deepEqual(MOBILE_DESTINATIONS.map(item => item.label), ["Home", "Categories", "Sell", "Messages", "Account"]);
  assert.deepEqual(MOBILE_DESTINATIONS.map(item => item.href), ["/mobile", "/mobile/categories", "/mobile/sell", "/mobile/messages", "/mobile/account"]);
});
test("each mobile page activates only its own destination", () => {
  for (const item of MOBILE_DESTINATIONS) assert.deepEqual(MOBILE_DESTINATIONS.filter(other => isMobileDestinationActive(item.href, other.href)).map(other => other.label), [item.label]);
  assert.equal(isMobileDestinationActive("/mobile/account/profile", "/mobile/account"), true);
  assert.equal(isMobileDestinationActive("/mobile/accounting", "/mobile/account"), false);
});
test("mobile carousel wraps through exactly three collections in both directions", () => {
  assert.equal(nextMobileSlide(0,-1),2); assert.equal(nextMobileSlide(2,1),0); assert.equal(nextMobileSlide(0,1),1); assert.equal(nextMobileSlide(1,-1),0);
});
