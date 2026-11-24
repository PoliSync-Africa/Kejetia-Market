import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

test("header utility actions remain compact and all five labels stay visible on desktop and mobile", async () => {
  const css = await readFile(new URL("../src/app/premium-interface-polish.css", import.meta.url), "utf8");
  const start = css.lastIndexOf("Approved compact utility header: keep all five actions visible at every viewport width.");
  assert.notEqual(start, -1, "the final responsive utility-header override should exist");
  const fix = css.slice(start);
  assert.match(fix, /\.header-actions\s*\{[\s\S]*?grid-template-columns: repeat\(5, minmax\(0, 1fr\)\) !important/);
  assert.match(fix, /\.wishlist-head > \.wishlist-action-label[\s\S]*?visibility: visible !important/);
  assert.match(fix, /\.account-avatar-only > \.account-profile-label[\s\S]*?visibility: visible !important/);
  assert.match(fix, /@media \(max-width: 760px\)[\s\S]*?\.header-actions\s*\{[\s\S]*?flex: 1 1 100% !important/);
  assert.match(fix, /@media \(max-width: 360px\)/);
  assert.doesNotMatch(fix, /\.header-actions\s*\{[^}]*overflow:\s*hidden/);
});
