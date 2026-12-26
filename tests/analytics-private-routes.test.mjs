import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

test("private one-to-one messaging routes are excluded from marketplace analytics", async () => {
  const policy = await readFile(new URL("../src/lib/analytics-path-policy.ts", import.meta.url), "utf8");
  const privatePrefixes = policy.match(/const PRIVATE_ROUTE_PREFIXES = \[([\s\S]*?)\];/)?.[1] || "";
  assert.match(privatePrefixes, /["']\/messages["']/);
});
