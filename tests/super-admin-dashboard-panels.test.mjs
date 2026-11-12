import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const read = (path) => readFileSync(new URL(path, import.meta.url), "utf8");
const dashboard = read("../src/app/super-admin/page.tsx");

test("Super Admin dashboard exposes the existing sensitive-action security control", () => {
  assert.match(dashboard, /href: "\/super-admin\/step-up"[^\n]*status: "Security control"/);
  assert.match(dashboard, /panel\.status === "Security control"/);
});

test("all four operational panels link to implemented pages and protected APIs", () => {
  const panels = [
    { path: "/admin/orders", status: "Read-only", page: "../src/app/admin/orders/page.tsx", api: "../src/app/api/admin/orders/route.ts" },
    { path: "/admin/products", status: "Existing panel", page: "../src/app/admin/products/page.tsx", api: "../src/app/api/admin/products/route.ts" },
    { path: "/admin/audit-logs", status: "Read-only", page: "../src/app/admin/audit-logs/page.tsx", api: "../src/app/api/admin/audit-logs/route.ts" },
    { path: "/admin/settings", status: "Read-only", page: "../src/app/admin/settings/page.tsx", api: "../src/app/api/admin/settings/route.ts" }
  ];
  for (const panel of panels) {
    const line = dashboard.split("\n").find((candidate) => candidate.includes(`href: "${panel.path}"`));
    assert.ok(line, `Expected dashboard entry for ${panel.path}`);
    assert.match(line, new RegExp(`status: "${panel.status}"`));
    assert.doesNotThrow(() => read(panel.page), `Expected implemented page for ${panel.path}`);
    assert.doesNotThrow(() => read(panel.api), `Expected API route for ${panel.path}`);
    assert.match(read(panel.api), /getCurrentSuperAdmin\(\{ requireRecentMfa: true \}\)/, `${panel.path} API must require recent MFA`);
  }
  assert.match(dashboard, /const available = .*panel\.status === "Existing panel".*panel\.status === "Read-only".*panel\.status === "Security control"/);
});

test("product moderation requires a reason and writes an audit record transactionally", () => {
  const route = read("../src/app/api/admin/products/route.ts");
  assert.match(route, /reason\.length < 8/);
  assert.match(route, /withTransaction/);
  assert.match(route, /collection\("admin_audit_log"\)\.insertOne/);
});

test("platform settings safely update the supported low-stock threshold and audit the change", () => {
  const route = read("../src/app/api/admin/settings/route.ts");
  const sellerProducts = read("../src/app/api/seller/products/route.ts");
  assert.match(route, /writableConfigurationAvailable: true/);
  assert.match(route, /getCurrentSuperAdmin\\(\\{ requireRecentMfa: true \\}\\)/);
  assert.match(route, /defaultLowStockThreshold/);
  assert.match(route, /withTransaction/);
  assert.match(route, /collection\\("admin_audit_log"\\)\\.insertOne/);
  assert.match(route, /enforced by application code/);
  assert.match(sellerProducts, /platformSettings/);
  assert.match(sellerProducts, /lowStockThreshold: defaultLowStockThreshold/);
});

test("dashboard requires a valid Super Admin session on the server", () => {
  assert.match(dashboard, /await getCurrentSuperAdmin\(\)/);
  assert.match(dashboard, /if \(!superAdmin\) redirect\("\/super-admin\/login"\)/);
});
