import test from "node:test";
import assert from "node:assert/strict";
import { shouldInitializeHomepagePrompts } from "../src/lib/homepage-prompt-route-policy.ts";

test("homepage prompt setup runs on the homepage", () => {
  assert.equal(shouldInitializeHomepagePrompts("/"), true);
});

test("homepage prompt setup is skipped on other routes", () => {
  for (const pathname of [
    "/products",
    "/products/example-item",
    "/account",
    "/seller",
    "/workspace",
    "/settings",
    "/about",
  ]) {
    assert.equal(shouldInitializeHomepagePrompts(pathname), false, pathname);
  }
});
