import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const dashboard = readFileSync(new URL("../src/app/super-admin/page.tsx", import.meta.url), "utf8");

test("Super Admin dashboard exposes the existing sensitive-action security control", () => {
  assert.match(dashboard, /href: "\/super-admin\/step-up"[^\n]*status: "Security control"/);
  assert.match(dashboard, /panel\.status === "Security control"/);
});

test("unimplemented operational panels remain unavailable rather than linking to missing pages", () => {
  for (const path of ["/admin/orders", "/admin/products", "/admin/audit-logs", "/admin/settings"]) {
    const line = dashboard.split("\n").find((candidate) => candidate.includes(`href: "${path}"`));
    assert.ok(line, `Expected dashboard entry for ${path}`);
    assert.match(line, /status: "Panel planned"/);
  }
  assert.match(dashboard, /const available = .*panel\.status === "Existing panel".*panel\.status === "Read-only".*panel\.status === "Security control"/);
});

test("dashboard requires a valid Super Admin session on the server", () => {
  assert.match(dashboard, /await getCurrentSuperAdmin\(\)/);
  assert.match(dashboard, /if \(!superAdmin\) redirect\("\/super-admin\/login"\)/);
});
