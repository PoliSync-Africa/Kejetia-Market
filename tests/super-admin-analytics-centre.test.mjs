import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { normalizeAnalyticsPublicPath } from "../src/lib/analytics-path-policy.ts";

const source = async path => readFile(new URL(path, import.meta.url), "utf8");

test("public analytics ingestion requires explicit consent and validates events", async () => {
  const route = await source("../src/app/api/analytics/events/route.ts");
  assert.ok(route.includes("body.consent !== true"));
  assert.ok(route.includes("safeEventName(body.event)"));
  assert.ok(route.includes("normalizeAnalyticsPublicPath(body.path)"));
  assert.ok(route.includes("consumeAuthRateLimit"));
  assert.ok(route.includes("hashIdentifier(visitorId)"));
  assert.ok(!route.includes("category: typeof body.category"));
  assert.ok(!route.includes('request.headers.get("x-forwarded-for")'));
});

test("analytics tracker observes consent and omits private page views", async () => {
  const tracker = await source("../src/components/MarketplaceAnalyticsTracker.tsx");
  const client = await source("../src/lib/analytics-client.ts");
  assert.ok(tracker.includes("readConsent()"));
  assert.ok(tracker.includes("analytics === true"));
  assert.ok(tracker.includes("kejetia-cookie-preferences-updated"));
  assert.ok(tracker.includes("isAnalyticsPublicPath(currentPath)"));
  assert.ok(tracker.includes('trackMarketplaceEvent("page_view")'));
  assert.ok(client.includes("/api/analytics/events"));
});

test("all analytics control APIs require recent Super Admin MFA", async () => {
  for (const path of [
    "../src/app/api/super-admin/analytics/route.ts",
    "../src/app/api/super-admin/search-console/route.ts",
    "../src/app/api/super-admin/ai-analyst/route.ts",
    "../src/app/api/super-admin/reports/route.ts"
  ]) {
    const route = await source(path);
    assert.ok(route.includes("getCurrentSuperAdmin({ requireRecentMfa: true })"), path);
    assert.ok(route.includes("Cache-Control"), path);
    assert.ok(route.includes("no-store"), path);
  }
});

test("analytics paths exclude private workspaces and reject traversal", () => {
  assert.equal(normalizeAnalyticsPublicPath("/"), "/");
  assert.equal(normalizeAnalyticsPublicPath("/products/64a1b2c3d4e5f67890123456"), "/products/:id");
  assert.equal(normalizeAnalyticsPublicPath("/category/women%20fashion"), "/category/women%20fashion");
  for (const path of [
    "/account",
    "/checkout/callback",
    "/orders/123456",
    "/seller/dashboard",
    "/admin/audit-logs",
    "/super-admin/analytics",
    "/workspace",
    "/reset-password",
    "//evil.example/path",
    "/catalog/../account",
    "/catalog/%2e%2e/account",
    "/catalog/%2E/account",
    "/products/%2faccount",
    "/products/%5caccount",
    "/catalog?q=personal",
    "/catalog#private"
  ]) {
    assert.equal(normalizeAnalyticsPublicPath(path), null, "must reject analytics path " + path);
  }
});

test("analytics opt-out clears stored visitor and session identifiers", async () => {
  const client = await source("../src/lib/analytics-client.ts");
  const tracker = await source("../src/components/MarketplaceAnalyticsTracker.tsx");
  assert.ok(client.includes("removeItem(VISITOR_KEY)"));
  assert.ok(client.includes("removeItem(SESSION_KEY)"));
  assert.ok(tracker.includes("clearAnalyticsIdentifiers()"));
  assert.ok(tracker.includes("if (!readConsent())"));
  assert.ok(tracker.includes("kejetia-cookie-preferences-updated"));
});

test("page views sent for private routes are ignored by the server collector", async () => {
  const collector = await source("../src/app/api/analytics/events/route.ts");
  assert.ok(collector.includes('event === "page_view"'));
  assert.ok(collector.includes("private_or_invalid_path"));
  assert.ok(collector.includes("path: normalizedPath || \"/\""));
});

test("Analytics Centre requires fresh MFA and can resume after step-up", async () => {
  const page = await source("../src/app/super-admin/analytics/page.tsx");
  const returnPolicy = await source("../src/lib/super-admin-step-up-return.ts");
  assert.ok(page.includes("getCurrentSuperAdmin({ requireRecentMfa: true })"));
  assert.ok(page.includes('redirect("/super-admin/step-up?next=%2Fsuper-admin%2Fanalytics")'));
  assert.ok(returnPolicy.includes('"/super-admin/analytics"'));
});

test("scheduled analytics reports require the bearer secret and direct-origin allowlist", async () => {
  const middleware = await source("../src/middleware.ts");
  const route = await source("../src/app/api/cron/analytics-reports/route.ts");
  const workflow = await source("../.github/workflows/analytics-reports.yml");
  assert.ok(middleware.includes('"/api/cron/analytics-reports"'));
  assert.ok(route.includes("process.env.CRON_SECRET"));
  assert.ok(route.includes("timingSafeEqual"));
  assert.ok(route.includes("if (!authorized(request))"));
  assert.ok(workflow.includes("PRODUCTION_SITE_URL"));
  assert.ok(workflow.includes("/api/cron/analytics-reports"));
  assert.ok(workflow.includes("Authorization: Bearer ${CRON_SECRET}"));
});
