import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { normalizeAnalyticsPublicPath } from "../src/lib/analytics-path-policy.ts";

const source = async path => readFile(new URL(path, import.meta.url), "utf8");

test("public analytics ingestion requires explicit consent and validates events", async () => {
  const route = await source("../src/app/api/analytics/events/route.ts");
  assert.match(route, /body\.consent !== true/);
  assert.match(route, /safeEventName\(body\.event\)/);
  assert.match(route, /normalizeAnalyticsPublicPath\(body\.path\)/);
  assert.match(route, /consumeAuthRateLimit/);
  assert.match(route, /hashIdentifier\(visitorId\)/);
  assert.doesNotMatch(route, /request\.headers\.get\(["']x-forwarded-for["']\)/);
});

test("analytics tracker does not run until stored optional analytics consent is true", async () => {
  const tracker = await source("../src/components/MarketplaceAnalyticsTracker.tsx");
  assert.match(tracker, /readConsent\(\)/);
  assert.match(tracker, /analytics === true/);
  assert.match(tracker, /kejetia-cookie-preferences-updated/);
  // Accept equivalent formatting while still requiring the event handler to invoke tracking.
  assert.match(tracker, /const onConsent = \(\) => \{\s*void track\(\);\s*\}/);
  assert.match(tracker, /if \(!active\) return;/);
  assert.match(tracker, /if \(!readConsent\(\)\)/);
  assert.match(tracker, /isAnalyticsPublicPath\(currentPath\)/);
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
    assert.match(route, /getCurrentSuperAdmin\(\{ requireRecentMfa: true \}\)/);
    assert.match(route, /Super Admin access required/);
    assert.match(route, /Cache-Control.*no-store/);
  }
});

test("manual analytics report generation writes a Super Admin audit event", async () => {
  const route = await source("../src/app/api/super-admin/reports/route.ts");
  assert.match(route, /collection\("admin_audit_log"\)\.insertOne/);
  assert.match(route, /action: "analytics_report_generated"/);
  assert.match(route, /targetType: "analytics_report"/);
  assert.match(route, /targetId: inserted\.insertedId/);
  assert.match(route, /period,/);
});

test("AI analyst invocations are audited without storing raw analytics evidence", async () => {
  const route = await source("../src/app/api/super-admin/ai-analyst/route.ts");
  assert.equal((route.match(/action: "analytics_ai_analysis_generated"/g) || []).length, 2);
  assert.match(route, /analystMode: "gemini_with_aggregated_data"/);
  assert.match(route, /analystMode: "rule_based"/);
  assert.match(route, /targetType: "analytics_analysis"/);
  assert.doesNotMatch(route, /evidence: result\.evidence|prompt: JSON\.stringify\(result\.evidence\)/);
  assert.doesNotMatch(route, /Cart-to-checkout signal is missing|No tracked purchases after checkout starts/);
  assert.match(route, /legacyCartAdds/);
  assert.match(route, /legacyCheckoutStarts/);
  assert.match(route, /not active conversion-funnel signals for the open marketplace/);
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

test("AI analyst rejects malformed, oversized, non-object, and unsupported request bodies", async () => {
  const route = await source("../src/app/api/super-admin/ai-analyst/route.ts");
  assert.match(route, /request\.text\(\)/);
  assert.match(route, /Buffer\.byteLength\(rawBody, "utf8"\) > 4096/);
  assert.match(route, /JSON\.parse\(rawBody\)/);
  assert.match(route, /Provide a valid JSON request body/);
  assert.match(route, /Request body must be a JSON object/);
  assert.match(route, /Unsupported request field/);
  assert.match(route, /isAnalyticsPeriod\(body\.period\)/);
  assert.match(route, /Unsupported analytics period/);
});

test("Search Console validates real dates, date order, final-data lag, and bounded date ranges", async () => {
  const route = await source("../src/app/api/super-admin/search-console/route.ts");
  const analytics = await source("../src/lib/marketplace-analytics.ts");
  assert.match(route, /requestedStartDate === null \? date\(start\) : requestedStartDate/);
  assert.match(route, /requestedEndDate === null \? date\(end\) : requestedEndDate/);
  assert.match(route, /validateSearchConsoleDateRange\(body\.startDate, body\.endDate\)/);
  assert.match(route, /if \(rangeError\).*status: 400/s);
  assert.match(analytics, /validateSearchConsoleDateRange/);
  assert.match(analytics, /parsed\.toISOString\(\)\.slice\(0, 10\) === value/);
  assert.match(analytics, /startDate > endDate/);
  assert.match(analytics, /latestFinalDate/);
  assert.match(analytics, /488 \* 24 \* 60 \* 60 \* 1000/);
});

test("analytics period validator accepts only supported string periods", async () => {
  const analytics = await source("../src/lib/marketplace-analytics.ts");
  assert.match(analytics, /ANALYTICS_PERIODS = \["daily", "weekly", "monthly", "quarterly", "annual", "30days"\]/);
  assert.match(analytics, /typeof value === "string".*includes\(value\)/s);
});


test("analytics path policy stores only normalized public paths", () => {
  assert.equal(normalizeAnalyticsPublicPath("/super-admin/analytics"), null);
  assert.equal(normalizeAnalyticsPublicPath("/account/profile"), null);
  assert.equal(normalizeAnalyticsPublicPath("/orders/123456789"), null);
  assert.equal(normalizeAnalyticsPublicPath("/products/123456789"), "/products/:id");
  assert.equal(normalizeAnalyticsPublicPath("/products/:id"), "/products/:id");
  assert.equal(
    normalizeAnalyticsPublicPath(normalizeAnalyticsPublicPath("/products/123456789")),
    "/products/:id"
  );
  assert.equal(normalizeAnalyticsPublicPath("/products?customer=private"), null);
  assert.equal(normalizeAnalyticsPublicPath("/%2Fsuper-admin"), null);
  assert.equal(normalizeAnalyticsPublicPath("/products/" + String.fromCharCode(0xd800)), null);
  assert.equal(normalizeAnalyticsPublicPath("/products/" + String.fromCharCode(0xdc00)), null);
});
