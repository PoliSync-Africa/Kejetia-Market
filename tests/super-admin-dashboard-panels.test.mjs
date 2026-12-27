import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const read = (path) => readFileSync(new URL(path, import.meta.url), "utf8");
const dashboard = read("../src/app/super-admin/page.tsx");
const availableStatuses = new Set(
  dashboard.match(/const available = \[([^\]]*)\]\.includes\(panel\.status\)/)?.[1]
    ?.match(/"([^"]+)"/g)
    ?.map((status) => status.slice(1, -1)) ?? []
);

test("Super Admin dashboard exposes the existing sensitive-action security control", () => {
  assert.ok(dashboard.includes('href: "/super-admin/step-up"') && dashboard.includes('status: "Security control"'));
  for (const status of ["Existing panel", "Read-only", "Security control", "Manual review", "Read-only checks", "Limited write access", "Campaign approval", "Trust & safety"]) {
    assert.ok(availableStatuses.has(status), `Expected available panel status ${status}`);
  }
});

test("all four operational panels link to implemented pages and protected APIs", () => {
  const panels = [
    { path: "/admin/orders", status: "Historical / read-only", page: "../src/app/admin/orders/page.tsx", api: "../src/app/api/admin/orders/route.ts" },
    { path: "/admin/products", status: "Existing panel", page: "../src/app/admin/products/page.tsx", api: "../src/app/api/admin/products/route.ts" },
    { path: "/admin/audit-logs", status: "Read-only", page: "../src/app/admin/audit-logs/page.tsx", api: "../src/app/api/admin/audit-logs/route.ts" },
    { path: "/admin/settings", status: "Limited write access", page: "../src/app/admin/settings/page.tsx", api: "../src/app/api/admin/settings/route.ts" }
  ];
  for (const panel of panels) {
    const line = dashboard.split("\n").find((candidate) => candidate.includes(`href: "${panel.path}"`));
    assert.ok(line, `Expected dashboard entry for ${panel.path}`);
    assert.ok(line.includes(`status: "${panel.status}"`), `Expected status for ${panel.path}`);
    assert.doesNotThrow(() => read(panel.page), `Expected implemented page for ${panel.path}`);
    assert.doesNotThrow(() => read(panel.api), `Expected API route for ${panel.path}`);
    assert.ok(read(panel.api).includes("getCurrentSuperAdmin({ requireRecentMfa: true })"), `${panel.path} API must require recent MFA`);
  }
  for (const status of ["Existing panel", "Read-only", "Security control", "Manual review", "Read-only checks", "Limited write access", "Campaign approval"]) {
    assert.ok(availableStatuses.has(status), `Expected available panel status ${status}`);
  }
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
  assert.ok(route.includes("writableConfigurationAvailable: true"));
  assert.ok(route.includes("getCurrentSuperAdmin({ requireRecentMfa: true })"));
  assert.ok(route.includes("defaultLowStockThreshold"));
  assert.ok(route.includes("withTransaction"));
  assert.ok(route.includes('collection("admin_audit_log").insertOne'));
  assert.ok(route.includes("Vendor subscription prices are GH₵85 monthly and GH₵960 yearly"));
  assert.ok(sellerProducts.includes("platformSettings"));
  assert.ok(sellerProducts.includes("lowStockThreshold: defaultLowStockThreshold"));
});

test("dashboard requires a valid Super Admin session on the server", () => {
  assert.ok(dashboard.includes("await getCurrentSuperAdmin()"));
  assert.ok(dashboard.includes('if (!superAdmin) redirect("/super-admin/login")'));
});


test("Super Admin dashboard and workspace menu expose system health without promoting legacy seller reconciliation", () => {
  const menu = read("../src/components/GlobalWorkspaceMenu.tsx");
  const healthPage = read("../src/app/super-admin/system-health/page.tsx");
  const healthClient = read("../src/app/super-admin/system-health/SystemHealthClient.tsx");
  assert.ok(!dashboard.includes('href: "/admin/reconciliation"'));
  assert.ok(dashboard.includes('href: "/super-admin/system-health"'));
  assert.ok(!menu.includes('href: "/admin/reconciliation"'));
  assert.ok(menu.includes('href: "/super-admin/system-health"'));
  assert.ok(healthPage.includes("await getCurrentSuperAdmin()"));
  assert.ok(healthPage.includes('redirect("/super-admin/login")'));
  assert.ok(healthClient.includes('fetch("/api/super-admin/system-health"'));
  assert.ok(healthClient.includes("external provider health is not actively probed."));
});

test("audit viewer exposes pagination and keeps API access protected", () => {
  const page = read("../src/app/admin/audit-logs/page.tsx");
  const route = read("../src/app/api/admin/audit-logs/route.ts");
  assert.ok(page.includes("ChevronLeft") && page.includes("ChevronRight"));
  assert.ok(page.includes('pageSize: "25"'));
  assert.ok(route.includes("getCurrentSuperAdmin({ requireRecentMfa: true })"));
  assert.ok(route.includes("totalPages: Math.ceil(totalItems / pageSize)"));
});


test("audit API supports bounded date/actor filters and safe, bounded CSV exports", () => {
  const route = read("../src/app/api/admin/audit-logs/route.ts");
  const page = read("../src/app/admin/audit-logs/page.tsx");
  assert.ok(route.includes('params.get("from")'));
  assert.ok(route.includes('params.get("to")'));
  assert.ok(route.includes('params.get("actorId")'));
  assert.ok(route.includes('params.get("targetType")'));
  assert.ok(route.includes('params.get("format") === "csv"'));
  assert.ok(route.includes("CSV export is limited to 5,000 records"));
  assert.ok(route.includes('Content-Type": "text/csv; charset=utf-8"'));
  assert.ok(route.includes('^[\\t\\r ]*[=+\\-@]'));
  assert.ok(page.includes("Apply filters"));
  assert.ok(page.includes("Export filtered CSV"));
  assert.ok(page.includes("setExportMessage"));
});


test("executive overview uses protected aggregate counts and ledger totals", () => {
  const route = read("../src/app/api/super-admin/overview/route.ts");
  const component = read("../src/components/SuperAdminOverviewMetrics.tsx");
  assert.ok(route.includes("getCurrentSuperAdmin()"));
  assert.ok(route.includes("getCurrentSuperAdmin({ requireRecentMfa: true })"));
  assert.ok(route.includes('code: "SUPER_ADMIN_AUTH_REQUIRED"'));
  assert.ok(route.includes('code: "RECENT_MFA_REQUIRED"'));
  assert.ok(component.includes('payload.code === "RECENT_MFA_REQUIRED"'));
  assert.ok(component.includes('href="/super-admin/step-up?next=%2Fsuper-admin"'));
  assert.ok(component.includes("Verify identity to continue"));
  assert.ok(route.includes('collection("orders").countDocuments'));
  assert.ok(route.includes('collection("order_disputes").countDocuments'));
  assert.ok(route.includes('collection("financial_ledger").aggregate'));
  assert.ok(route.includes('collection("seller_payouts").countDocuments'));
  assert.doesNotMatch(route, /commissionRatePercent\s*:\s*5/);
  assert.doesNotMatch(component, /Platform fees · \{data\.finance\.commissionRatePercent\}%/);
  assert.match(component, /Recorded platform fees \(historical ledger\)/);
  assert.ok(component.includes('fetch("/api/super-admin/overview"'));
  assert.ok(component.toLowerCase().includes("payout eligibility does not mean funds have been transferred"));
  assert.ok(dashboard.includes("<SuperAdminOverviewMetrics />"));
});


test("Super Admin system health uses runtime provider variables and handles expired MFA", () => {
  const route = read("../src/app/api/super-admin/system-health/route.ts");
  const client = read("../src/app/super-admin/system-health/SystemHealthClient.tsx");
  assert.ok(route.includes("getCurrentSuperAdmin({ requireRecentMfa: true })"));
  assert.ok(route.includes("process.env.FLW_SECRET_HASH"));
  assert.ok(!route.includes("process.env.FLUTTERWAVE_SECRET_HASH"));
  assert.ok(route.includes('process.env.BREVO_API_KEY || ""'));
  assert.ok(!route.includes("process.env.EMAIL_PROVIDER_API_KEY"));
  assert.ok(route.includes("process.env.ARKESEL_SENDER_ID"));
  assert.ok(route.includes("EMAIL_VERIFICATION_CODE_PEPPER"));
  assert.ok(route.includes("verificationPepperConfigured"));
  assert.ok(route.includes("databaseLatencyMs"));
  assert.ok(route.includes("timeoutMS: 3000"));
  assert.ok(route.includes('code: "SUPER_ADMIN_AUTH_REQUIRED"'));
  assert.ok(route.includes('code: "RECENT_MFA_REQUIRED"'));
  assert.ok(route.includes("const timestamp = new Date().toISOString()"));
  assert.ok(route.includes('process.env.SUPER_ADMIN_MFA_STAGING_MODE === "true"'));
  assert.ok(route.includes("process.env.MFA_STAGING_MONGODB_URI"));
  assert.ok(route.includes("process.env.R2_PUBLIC_URL"));
  assert.ok(client.includes('payload.code === "SUPER_ADMIN_AUTH_REQUIRED"'));
  assert.ok(client.includes('payload.code === "RECENT_MFA_REQUIRED"'));
  assert.ok(client.includes('state === "authentication-required"'));
  assert.ok(client.includes('state === "reauthentication-required"'));
  assert.ok(client.includes('href="/super-admin/login"'));
  assert.ok(client.includes('href="/super-admin/step-up"'));
});


test("complaints panel is exposed when its existing Trust & safety feature is enabled", () => {
  assert.ok(dashboard.includes('title: "Complaints & payment assistance"'));
  assert.ok(dashboard.includes('href: "/super-admin/complaints"'));
  assert.ok(dashboard.includes('status: "Trust & safety"'));
  assert.ok(availableStatuses.has("Trust & safety"), "Trust & safety status must render an Open panel link");
  const page = read("../src/app/super-admin/complaints/page.tsx");
  const route = read("../src/app/api/super-admin/complaints/route.ts");
  assert.ok(page.includes("ComplaintsQueueClient"));
  assert.ok(route.includes('getCurrentSuperAdmin({ requireRecentMfa: true })'));
  assert.ok(route.includes('action: "complaint_status_changed"'));
});
