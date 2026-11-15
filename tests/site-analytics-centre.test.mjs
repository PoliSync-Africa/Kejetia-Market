import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { normalizeTrackedPublicPath } from "../src/lib/site-analytics-policy.ts";
import { resolveAnalyticsDateRange } from "../src/lib/site-analytics-period.ts";

const read = async path => (await readFile(new URL(path, import.meta.url), "utf8"));
const [tracker, collector, reportApi, aiApi, savedReportsApi, searchConsole, stepUpPage, deliveryPage, payoutPage, dashboard] = await Promise.all([
  read("../src/components/PrivacyAwareAnalyticsTracker.tsx"),
  read("../src/app/api/analytics/collect/route.ts"),
  read("../src/app/api/super-admin/analytics/report/route.ts"),
  read("../src/app/api/super-admin/analytics/ai/route.ts"),
  read("../src/app/api/super-admin/analytics/reports/route.ts"),
  read("../src/lib/search-console.ts"),
  read("../src/app/super-admin/step-up/page.tsx"),
  read("../src/app/super-admin/delivery-tracking/page.tsx"),
  read("../src/app/super-admin/payout-verification/page.tsx"),
  read("../src/app/super-admin/page.tsx"),
]);

test("public analytics paths are normalized and sensitive routes are excluded", () => {
  assert.equal(normalizeTrackedPublicPath("/"), "/");
  assert.equal(normalizeTrackedPublicPath("/phones/64a1b2c3d4e5f67890123456"), "/phones/:id");
  assert.equal(normalizeTrackedPublicPath("/category/women%20fashion"), "/category/women%20fashion");
  for (const path of [
    "/api/analytics/collect",
    "/account",
    "/checkout",
    "/orders/123456789",
    "/seller/analytics",
    "/admin/audit-logs",
    "/super-admin/analytics",
    "/workspace",
    "//evil.example/path",
    "/path?email=someone%40example.com",
    "/path#fragment",
    "/../account",
    "/catalog/../account",
    "/catalog/%2e%2e/account",
    "/catalog/%2E/account",
    "/path\\\u002f..",
  ]) {
    assert.equal(normalizeTrackedPublicPath(path), null, `must not track ${path}`);
  }
});

test("report ranges support daily, weekly, monthly and annual calendar windows", () => {
  const now = new Date("2026-11-15T12:30:00.000Z");
  assert.deepEqual(resolveAnalyticsDateRange("daily", null, null, now), { period: "daily", from: "2026-11-15", to: "2026-11-15" });
  assert.deepEqual(resolveAnalyticsDateRange("weekly", null, null, now), { period: "weekly", from: "2026-11-09", to: "2026-11-15" });
  assert.deepEqual(resolveAnalyticsDateRange("monthly", null, null, now), { period: "monthly", from: "2026-11-01", to: "2026-11-15" });
  assert.deepEqual(resolveAnalyticsDateRange("annual", null, null, now), { period: "annual", from: "2026-01-01", to: "2026-11-15" });
  assert.deepEqual(resolveAnalyticsDateRange("weekly", "2026-11-01", "2026-11-03", now), { period: "weekly", from: "2026-11-01", to: "2026-11-03" });
});

test("calendar range parser rejects invalid and excessive ranges", () => {
  assert.throws(() => resolveAnalyticsDateRange("daily", "2026-02-30", "2026-03-01"), /valid start date and end date/i);
  assert.throws(() => resolveAnalyticsDateRange("annual", "2025-01-01", "2026-11-15"), /370-day/i);
  assert.throws(() => resolveAnalyticsDateRange("daily", "2026-11-10", "2026-11-09"), /valid start date and end date/i);
  assert.throws(() => resolveAnalyticsDateRange("daily", "2026-11-16", "2026-11-16", new Date("2026-11-15T12:30:00.000Z")), /cannot be in the future/i);
});

test("visitor measurement does not run without analytics opt-in and strips sensitive page paths", () => {
  assert.match(tracker, /parsed\.analytics === true/);
  assert.match(tracker, /analyticsConsent !== true/);
  assert.match(tracker, /analyticsConsent: true/);
  assert.match(tracker, /path: pathname/);
  assert.doesNotMatch(tracker, /userId:|accountId:|x-forwarded-for|navigator\.userAgent/);
  assert.match(collector, /body\.analyticsConsent !== true/);
  assert.match(collector, /normalizeTrackedPublicPath\(body\.path\)/);
  assert.match(collector, /createHash\("sha256"\)\.update\(visitorId\)/);
  assert.match(collector, /ttl_site_analytics_events_90_days/);
  assert.doesNotMatch(collector, /headers\.get\("x-forwarded-for"\)|headers\.get\("x-real-ip"\)/);
});

test("all private analytics/reporting APIs require a recent Super Admin MFA check", () => {
  for (const source of [reportApi, aiApi, savedReportsApi]) {
    assert.match(source, /getCurrentSuperAdmin\(\{ requireRecentMfa: true \}\)/);
    assert.match(source, /Cache-Control": "no-store"/);
  }
  assert.match(aiApi, /consumeAiRateLimit\(request, "super-admin-analytics-analyst", 6\)/);
  assert.match(aiApi, /GEMINI_API_KEY/);
  assert.match(savedReportsApi, /730 \* 24 \* 60 \* 60 \* 1000/);
});

test("search visibility is reported only through the configured Google Search Console property", () => {
  assert.match(searchConsole, /SEARCH_CONSOLE_SITE_URL/);
  assert.match(searchConsole, /GOOGLE_SEARCH_CONSOLE_SERVICE_ACCOUNT_JSON/);
  assert.match(searchConsole, /configuredEmpty\("not_configured"/);
  assert.match(searchConsole, /webmasters\.readonly/);
  assert.match(searchConsole, /searchAnalytics\/query/);
  assert.doesNotMatch(searchConsole, /NEXT_PUBLIC_GOOGLE_SEARCH_CONSOLE/);
});

test("the analytics centre is linked in Super Admin and can be a safe MFA return destination", async () => {
  assert.match(dashboard, /Analytics & AI Intelligence Centre/);
  assert.match(dashboard, /href: "\/super-admin\/analytics"/);
  const returnPolicy = await read("../src/lib/super-admin-step-up-return.ts");
  assert.match(returnPolicy, /"\/super-admin\/analytics"/);
  assert.match(stepUpPage, /isAllowedSuperAdminStepUpReturnPath\(requestedPath\)/);
  assert.match(stepUpPage, /router\.replace\(safePath\)/);
  assert.match(deliveryPage, /requireRecentMfa: true/);
  assert.match(payoutPage, /requireRecentMfa: true/);
});
