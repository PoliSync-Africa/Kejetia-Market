import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

test("visitor sign-in prompt animates with transform instead of layout-affecting left", async () => {
  const styles = await readFile(new URL("../src/app/globals.css", import.meta.url), "utf8");
  const start = styles.indexOf(".visitor-signin-cta {");
  const end = styles.indexOf(".visitor-signin-cta:hover", start);
  assert.notEqual(start, -1);
  assert.notEqual(end, -1);
  const block = styles.slice(start, end);
  assert.match(block, /will-change:\s*transform/);
  assert.doesNotMatch(block, /will-change:\s*left/);
  assert.match(styles, /@keyframes visitor-signin-traverse\s*\{\s*from \{ transform: translateX\(0\); \}\s*to \{ transform: translateX\(var\(--visitor-signin-travel\)\); \}/);
  assert.doesNotMatch(styles, /@keyframes visitor-signin-traverse\s*\{\s*from \{ left:/);
});
