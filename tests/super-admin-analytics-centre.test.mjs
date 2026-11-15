import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { normalizeAnalyticsPublicPath } from "../src/lib/analytics-path-policy.ts";

const source = async path => readFile(new URL(path, import.meta.url), "utf8");

test("public analytics ingestion requires explicit consent and validates events", async () => {
  const route = await source("../src/app/api/analytics/events/route.ts");
  assert.match(route, /body\.consent !== true/);
  assert.match(route, /safeEventName\(body\.event\)/);
  assert.match(route, /safeAnalyticsPath\(body\.path\)/);
  assert.match(route, /consumeAuthRateLimit/);
  assert.match(route, /hashIdentifier\(visitorId\)/);
  assert.doesNotMatch(route, /request\.headers\.get\(["']x-forwarded-for["']\)/);
});

test("analytics tracker does not run until stored optional analytics consent is true", async () => {
  const tracker = await source("../src/components/MarketplaceAnalyticsTracker.tsx");
  assert.match(tracker, /readConsent\(\)/);
  assert.match(tracker, /analytics === true/);
  assert.match(tracker, /kejetia-cookie-preferences-updated/);
  assert.match(tracker, /trackMarketplaceEvent/);
  const client = await source("../src/lib/analytics-client.ts");
  assert.match(client, /\/api\/analytics\/events/);
  assert.doesNotMatch(tracker, /useSearchParams/);
});

test("all privileged analytics endpoints verify Super Admin access", async () => {
  for (const path of [
    "../src/app/api/super-admin/analytics/route.ts",
    "../src/app/api/super-admin/search-console/route.ts",
    "../src/app/api/super-admin/ai-analyst/route.ts",
    "../src/app/api/super-admin/reports/route.ts"
  ]) {
    const route = await source(path);
    assert.match(route, /getCurrentSuperAdmin/);
    assert.match(route, /Super Admin access (with recent MFA )?required/);
    assert.match(route, /Cache-Control.*no-store/);
  }
});

test("scheduled analytics reports require the shared cron bearer secret", async () => {
  const route = await source("../src/app/api/cron/analytics-reports/route.ts");
  assert.match(route, /process\.env\.CRON_SECRET/);
  assert.match(route, /timingSafeEqual/);
  assert.match(route, /Authorization|authorization/);
  assert.match(route, /generatedBySchedule/);
});

test("Super Admin navigation exposes the analytics centre without merging or deployment hooks", async () => {
  const page = await source("../src/app/super-admin/page.tsx");
  const route = await source("../src/app/super-admin/analytics/page.tsx");
  const workflow = await source("../.github/workflows/analytics-reports.yml");
  assert.match(page, /\/super-admin\/analytics/);
  assert.match(route, /getCurrentSuperAdmin/);
  assert.match(route, /redirect\(["']\/super-admin\/login["']\)/);
  assert.match(workflow, /CRON_SECRET/);
  assert.match(workflow, /workflow_dispatch/);
  assert.doesNotMatch(workflow, /git push|deploy/i);
});


test("analytics paths exclude private workspaces and reject path traversal", () => {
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
    "/catalog#private",
  ]) assert.equal(normalizeAnalyticsPublicPath(path), null, "must reject analytics path " + path);
});

test("analytics opt-out clears browser identifiers and the tracker skips private routes", async () => {
  const client = await source("../src/lib/analytics-client.ts");
  const tracker = await source("../src/components/MarketplaceAnalyticsTracker.tsx");
  assert.match(client, /removeItem\\(VISITOR_KEY\\)/);
  assert.match(client, /removeItem\\(SESSION_KEY\\)/);
  assert.match(tracker, /clearAnalyticsIdentifiers\\(\\)/);
  assert.match(tracker, /isAnalyticsPublicPath\\(currentPath\\)/);
  assert.match(tracker, /kejetia-cookie-preferences-updated/);
  const collector = await source("../src/app/api/analytics/events/route.ts");
  assert.match(collector, /event === "page_view"/);
  assert.match(collector, /private_or_invalid_path/);
});

test("Analytics Centre pages and APIs require fresh MFA and return safely after step-up", async () => {
  const page = await source("../src/app/super-admin/analytics/page.tsx");
  const returnPolicy = await source("../src/lib/super-admin-step-up-return.ts");
  for (const path of [
    "../src/app/api/super-admin/analytics/route.ts",
    "../src/app/api/super-admin/search-console/route.ts",
    "../src/app/api/super-admin/ai-analyst/route.ts",
    "../src/app/api/super-admin/reports/route.ts",
  ]) {
    const route = await source(path);
    assert.match(route, /getCurrentSuperAdmin\\(\\{ requireRecentMfa: true \\}\\)/);
  }
  assert.match(page, /getCurrentSuperAdmin\\(\\{ requireRecentMfa: true \\}\\)/);
  assert.match(page, /redirect\\("\\/super-admin\\/step-up\\?next=%2Fsuper-admin%2Fanalytics"\\)/);
  assert.match(returnPolicy, /"\\/super-admin\\/analytics"/);
});
