import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

const source = async path => readFile(new URL(path, import.meta.url), "utf8");

test("vendor contact clicks are measured as cookieless aggregates without transmitting contact details", async () => {
  const tracker = await source("../src/components/MarketplaceAnalyticsTracker.tsx");
  const client = await source("../src/lib/analytics-client.ts");
  const events = await source("../src/lib/marketplace-analytics.ts");
  const route = await source("../src/app/api/analytics/events/route.ts");
  assert.match(tracker, /if \(!readConsent\(\) \|\| !isAnalyticsPublicPath\(pathname \|\| "\/"\)\) return/);
  assert.match(tracker, /data-analytics-event/);
  assert.match(tracker, /tel:/);
  assert.match(tracker, /const isWhatsApp =/);
  assert.match(tracker, /trackMarketplaceEvent\("contact_click"\)/);
  assert.match(client, /"contact_click"/);
  assert.match(events, /"contact_click"/);
  assert.match(route, /safeEventName\(body\.event\)/);
  assert.match(route, /body\.consent !== true/);
  assert.match(route, /!normalizedPath && \(event === "page_view" \|\| event === "contact_click"\)/);
  assert.match(route, /reason: "private_or_invalid_path"/);
  assert.doesNotMatch(tracker, /phoneNumber|messageText|destinationPhone/);
});

test("Super Admin analytics reports and exports consented vendor contact click totals", async () => {
  const route = await source("../src/app/api/super-admin/analytics/route.ts");
  const centre = await source("../src/components/SuperAdminAnalyticsCentre.tsx");
  assert.match(route, /contactClicks: eventMap\.contact_click \|\| 0/);
  assert.match(centre, /contactClicks: number/);
  assert.match(centre, /Vendor contact clicks/);
  assert.match(centre, /data\.analytics\.contactClicks/);
});
