import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { MOBILE_DESTINATIONS, MOBILE_MENU_EVENT, isMobileDestinationActive, nextMobileSlide, isPhoneUserAgent } from "../src/lib/mobile-navigation.mjs";
const read = path => readFileSync(new URL("../" + path, import.meta.url), "utf8");
test("mobile bar is the menu button followed by the four approved destinations", () => {
  assert.deepEqual(MOBILE_DESTINATIONS.map(item => item.label), ["Categories", "Sell", "Messages", "Account"]);
  assert.deepEqual(MOBILE_DESTINATIONS.map(item => item.href), ["/mobile/categories", "/mobile/sell", "/mobile/messages", "/mobile/account"]);
  const nav = read("src/components/mobile/MobileBottomNav.tsx");
  assert.match(nav, /MOBILE_MENU_EVENT/);
  assert.equal(typeof MOBILE_MENU_EVENT, "string");
});
test("each mobile page activates only its own destination", () => {
  for (const item of MOBILE_DESTINATIONS) assert.deepEqual(MOBILE_DESTINATIONS.filter(other => isMobileDestinationActive(item.href, other.href)).map(other => other.label), [item.label]);
  assert.equal(isMobileDestinationActive("/mobile/account/profile", "/mobile/account"), true);
  assert.equal(isMobileDestinationActive("/mobile/accounting", "/mobile/account"), false);
});
test("mobile carousel wraps through exactly three collections in both directions", () => {
  assert.equal(nextMobileSlide(0,-1),2); assert.equal(nextMobileSlide(2,1),0); assert.equal(nextMobileSlide(0,1),1); assert.equal(nextMobileSlide(1,-1),0);
});
test("phones get the mobile storefront; tablets and computers do not", () => {
  assert.equal(isPhoneUserAgent("Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Mobile/15E148 Safari/604.1"), true);
  assert.equal(isPhoneUserAgent("Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0 Mobile Safari/537.36"), true);
  assert.equal(isPhoneUserAgent("Mozilla/5.0 (iPad; CPU OS 17_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.0 Mobile/15E148 Safari/604.1"), false);
  assert.equal(isPhoneUserAgent("Mozilla/5.0 (Linux; Android 14; SM-X710) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0 Safari/537.36"), false);
  assert.equal(isPhoneUserAgent("Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0 Safari/537.36"), false);
  assert.equal(isPhoneUserAgent("Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.0 Safari/605.1.15"), false);
  assert.equal(isPhoneUserAgent(""), false);
});
test("one mobile storefront only: /mobile redirects home and the old phone bar is not rendered with the new one", () => {
  assert.match(read("src/app/mobile/page.tsx"), /permanentRedirect\("\/"\)/);
  const home = read("src/app/HomePageClient.tsx");
  assert.match(home, /mobileLayout \? <MobileBottomNav \/> : <nav className="mobile-bottom-nav"/);
  assert.match(read("src/app/page.tsx"), /isPhoneUserAgent/);
  assert.doesNotMatch(read("src/components/mobile/MobileCollections.tsx"), /<Pause|<Play|Pause mobile collections/);
});
