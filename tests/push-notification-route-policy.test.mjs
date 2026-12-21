import test from "node:test";
import assert from "node:assert/strict";
import { shouldInitializePushNotifications } from "../src/lib/push-notification-route-policy.ts";

test("push settings initialize on the homepage", () => {
  assert.equal(shouldInitializePushNotifications("/"), true);
});

test("push settings do not initialize on other routes", () => {
  for (const pathname of [
    "/products",
    "/products/example-item",
    "/account",
    "/seller",
    "/workspace",
    "/settings",
    "/about",
  ]) {
    assert.equal(shouldInitializePushNotifications(pathname), false, pathname);
  }
});
