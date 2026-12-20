import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

const route = await readFile(new URL("../src/app/api/advertising/events/route.ts", import.meta.url), "utf8");

test("advertising click bursts have a stricter server-side rate limit than general events", () => {
  assert.match(route, /if \(eventType === "click"\)/);
  assert.match(route, /"advertising-click-measurement:" \+ visitorKey/);
  assert.match(route, /advertising-click-measurement:[\s\S]{0,180}?\n\s*20,/);
  assert.match(route, /Advertising click rate limit exceeded/);
  assert.match(route, /status: 429, headers: \{ \.\.\.noStore, "Retry-After": "900" \}/);
  assert.match(route, /"advertising-measurement:" \+ visitorKey/);
  assert.match(route, /120,/);
});

test("click abuse guard preserves consent, campaign eligibility, and daily deduplication", () => {
  assert.match(route, /body\.consent !== true/);
  assert.match(route, /status: \{ \$in: \[\.\.\.LIVE_AD_STATUSES\] \}/, "measure every promotion the public feed can show");
  assert.match(route, /billingStatus: \{ \$in: \["paid", "admin_comped"\] \}/);
  assert.match(route, /One consented, anonymous unique event per visitor, campaign, event type, and UTC day/);
  assert.match(route, /hashIdentifier\(\[campaign\.\_id\.toString\(\), eventType, visitorKey, day\]\.join\(":"\)\)/);
  assert.doesNotMatch(route, /visitorId,\s*day,/);
});
