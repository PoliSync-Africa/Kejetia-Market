import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

const read = (path) => readFile(new URL(path, import.meta.url), "utf8");

test("cookie consent banner provides accept, reject, and manage controls", async () => {
  const banner = await read("../src/components/CookieConsentBanner.tsx");
  assert.match(banner, />Accept</);
  assert.match(banner, />Reject</);
  assert.match(banner, /Manage preferences/);
  assert.match(banner, /href="\/cookies"/);
  assert.match(banner, /kejetia-cookie-preferences/);
  assert.doesNotMatch(banner, /Meta Pixel|metapixel/i);
  assert.doesNotMatch(banner, /Choose whether to accept or reject optional cookies, or manage your preferences at any time/);
});

test("cookie banner remembers consent and repeats rejection reminders at randomized intervals", async () => {
  const banner = await read("../src/components/CookieConsentBanner.tsx");
  assert.match(banner, /save\(true, true\)/);
  assert.match(banner, /save\(false, false\)/);
  assert.match(banner, /!analytics && !advertising/);
  assert.match(banner, /"customized"/);
  assert.match(banner, /kejetia-cookie-consent-decision/);
  assert.match(banner, /CONSENT_RENEWAL_MS = 180 \* 24 \* 60 \* 60 \* 1000/);
  assert.match(banner, /if \(!decisionRaw\)/);
  assert.match(banner, /Date\.now\(\) - decidedAt >= CONSENT_RENEWAL_MS/);
  assert.ok(banner.includes("const MIN_REJECTION_REMINDER_MS = 7 * 24 * 60 * 60 * 1000;"));
  assert.ok(banner.includes("const MAX_REJECTION_REMINDER_MS = 21 * 24 * 60 * 60 * 1000;"));
  assert.match(banner, /Math\.random\(\)/);
  assert.match(banner, /decision\.choice === "rejected"/);
  assert.match(banner, /nextReminderAt/);
  assert.match(banner, /randomRejectionReminderAt\(now\)/);
  assert.match(banner, /kejetia-cookie-preferences-updated/);
});

test("cookie preferences page keeps saved choices and reminder schedule synchronized", async () => {
  const preferences = await read("../src/app/cookies/CookiesClient.tsx");
  assert.match(preferences, /kejetia-cookie-consent-decision/);
  assert.match(preferences, /nextAnalytics && nextAdvertising/);
  assert.match(preferences, /!nextAnalytics && !nextAdvertising/);
  assert.match(preferences, /"customized"/);
  const banner = await read("../src/components/CookieConsentBanner.tsx");
  assert.ok(banner.includes('"accepted" | "rejected" | "customized"'));
  assert.match(preferences, /nextReminderAt: randomRejectionReminderAt\(now\)/);
  assert.match(preferences, /kejetia-cookie-preferences-updated/);
});

test("cookie consent banner is mounted in the shared application layout", async () => {
  const layout = await read("../src/app/layout.tsx");
  assert.match(layout, /import CookieConsentBanner from "@\/components\/CookieConsentBanner"/);
  assert.match(layout, /<CookieConsentBanner \/>/);
});

test("push notification settings retain an explicit opt-in and disable control", async () => {
  const push = await read("../src/components/PwaPushNotifications.tsx");
  assert.match(push, /Notification\.requestPermission\(\)/);
  assert.match(push, /Enable notifications/);
  assert.match(push, /Disable notifications/);
  assert.match(push, /Stay informed with order notifications/);
});
