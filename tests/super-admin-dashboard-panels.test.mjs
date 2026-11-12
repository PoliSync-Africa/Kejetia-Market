import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const read = (path) => readFileSync(new URL(path, import.meta.url), "utf8");
const dashboard = read("../src/app/super-admin/page.tsx");

test("Super Admin dashboard exposes the existing sensitive-action security control", () => {
  assert.ok(dashboard.includes('href: "/super-admin/step-up"') && dashboard.includes('status: "Security control"'));
  assert.ok(dashboard.includes('panel.status === "Security control"'));
});

test("all four operational panels link to implemented pages and protected APIs", () => {
  const panels = [
    { path: "/admin/orders", status: "Read-only", page: "../src/app/admin/orders/page.tsx", api: "../src/app/api/admin/orders/route.ts" },
    { path: "/admin/products", status: "Existing panel", page: "../src/app/admin/products/page.tsx", api: "../src/app/api/admin/products/route.ts" },
    { path: "/admin/audit-logs", status: "Read-only", page: "../src/app/admin/audit-logs/page.tsx", api: "../src/app/api/admin/audit-logs/route.ts" },
    { path: "/admin/settings", status: "Configurable", page: "../src/app/admin/settings/page.tsx", api: "../src/app/api/admin/settings/route.ts" }
  ];
  for (const panel of panels) {
    const line = dashboard.split("\n").find((candidate) => candidate.includes(`href: "${panel.path}"`));
    assert.ok(line, `Expected dashboard entry for ${panel.path}`);
    assert.ok(line.includes(`status: "${panel.status}"`), `Expected status for ${panel.path}`);
    assert.doesNotThrow(() => read(panel.page), `Expected implemented page for ${panel.path}`);
    assert.doesNotThrow(() => read(panel.api), `Expected API route for ${panel.path}`);
    assert.ok(read(panel.api).includes("getCurrentAdminPanelViewer("), `${panel.path} API must enforce Super Admin MFA or an explicit staff read permission`);
  }
  assert.ok(dashboard.includes('panel.status === "Existing panel"') && dashboard.includes('panel.status === "Read-only"') && dashboard.includes('panel.status === "Security control"'));
});

test("product moderation requires a reason and writes an audit record transactionally", () => {
  const route = read("../src/app/api/admin/products/route.ts");
  assert.ok(route.includes("reason.length < 8"));
  assert.ok(route.includes("withTransaction"));
  assert.ok(route.includes('collection("admin_audit_log").insertOne'));
});

test("platform settings safely update the supported low-stock threshold and audit the change", () => {
  const route = read("../src/app/api/admin/settings/route.ts");
  const sellerProducts = read("../src/app/api/seller/products/route.ts");
  assert.ok(route.includes('writableConfigurationAvailable: viewer.kind === "super-admin"'));
  assert.ok(route.includes('editableSettings: viewer.kind === "super-admin" ? ["defaultLowStockThreshold"] : []'));
  assert.ok(route.includes("getCurrentSuperAdmin({ requireRecentMfa: true })"));
  assert.ok(route.includes("defaultLowStockThreshold"));
  assert.ok(route.includes("withTransaction"));
  assert.ok(route.includes('collection("admin_audit_log").insertOne'));
  assert.ok(route.includes("Platform fee, tax and seller-approval policy remain read-only"));
  assert.ok(sellerProducts.includes("platformSettings"));
  assert.ok(sellerProducts.includes("lowStockThreshold: defaultLowStockThreshold"));
});

test("dashboard requires a valid Super Admin session on the server", () => {
  assert.ok(dashboard.includes("await getCurrentSuperAdmin()"));
  assert.ok(dashboard.includes('if (!superAdmin) redirect("/super-admin/login")'));
});
