import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

const read = (path) => readFile(new URL(path, import.meta.url), "utf8");

test("cookie consent banner provides accept, reject, and settings controls", async () => {
  const banner = await read("../src/components/CookieConsentBanner.tsx");
  assert.match(banner, /Accept all/);
  assert.match(banner, /Reject optional/);
  assert.match(banner, /href="\/cookies"/);
  assert.match(banner, /kejetia-cookie-preferences/);
});

test("cookie banner saves explicit choices and notifies existing trackers", async () => {
  const banner = await read("../src/components/CookieConsentBanner.tsx");
  assert.match(banner, /save\(true, true\)/);
  assert.match(banner, /save\(false, false\)/);
  assert.match(banner, /kejetia-cookie-preferences-updated/);
  assert.match(banner, /setVisible\(false\)/);
  assert.match(banner, /Optional tracking stays off unless you choose to allow it/);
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
