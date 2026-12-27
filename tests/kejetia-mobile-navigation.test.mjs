import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { MOBILE_DESTINATIONS, MOBILE_MENU_EVENT, isMobileDestinationActive, mobileAccountLabel, nextMobileSlide, isPhoneUserAgent } from "../src/lib/mobile-navigation.mjs";
const read = path => readFileSync(new URL("../" + path, import.meta.url), "utf8");
test("mobile bar is Home, Categories, Wishlist, Messages, Account; the menu and bell live in the header", () => {
  assert.deepEqual(MOBILE_DESTINATIONS.map(item => item.label), ["Home", "Categories", "Wishlist", "Messages", "Account"]);
  assert.deepEqual(MOBILE_DESTINATIONS.map(item => item.href), ["/", "/mobile/categories", "/?saved=1", "/mobile/messages", "/account"]);
  assert.equal(mobileAccountLabel(false), "Sign in");
  assert.equal(mobileAccountLabel(true), "Account");
  assert.equal(mobileAccountLabel(undefined), "Account", "do not flash Sign in while the session is still being checked");
  const nav = read("src/components/mobile/MobileBottomNav.tsx");
  assert.doesNotMatch(nav, /<Menu|<Bell/, "Menu and Notifications are no longer in the bottom bar");
  assert.equal(typeof MOBILE_MENU_EVENT, "string");
  const css = read("src/app/mobile-storefront.css");
  assert.match(css, /grid-template-areas: "menu logo actions actions" "search search search filter" !important/);
  assert.match(css, /\.notification-wrap \{ order: 1 !important;[^}]*\}[\s\S]*\.storefront-language-wrap \{ order: 2 !important; \}[\s\S]*\.header-support-menu-wrap \{ order: 3 !important; \}/, "bell, then language, then support on the far right");
});
test("each mobile page activates only its own destination", () => {
  for (const item of MOBILE_DESTINATIONS) assert.deepEqual(MOBILE_DESTINATIONS.filter(other => isMobileDestinationActive(item.href, other.href)).map(other => other.label), [item.label]);
  assert.equal(isMobileDestinationActive("/mobile/messages/thread", "/mobile/messages"), true);
  assert.equal(isMobileDestinationActive("/mobile/messagesx", "/mobile/messages"), false);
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
  assert.match(home, /mobileLayout \? <MobileBottomNav[\s\S]{0,900}?\/> : <nav className="mobile-bottom-nav"/);
  assert.match(read("src/app/page.tsx"), /isPhoneUserAgent/);
  assert.doesNotMatch(read("src/components/mobile/MobileCollections.tsx"), /<Pause|<Play|Pause mobile collections/);
});
test("phone storefront: announcements first with no arrows, Wishlist and Messages counted in the bar, footer always rendered", () => {
  const css = read("src/app/mobile-storefront.css");
  assert.match(css, /\.header > \.market-announcement-carousel \{ order: 0 !important/);
  assert.match(css, /\.header \.market-announcement-step \{ display: none !important; \}/);
  assert.doesNotMatch(read("src/components/mobile/MobileCollections.tsx"), /Previous mobile collection|Next mobile collection/);
  const home = read("src/app/HomePageClient.tsx");
  assert.match(home, /counts=\{\{ wishlist: wishlist\.length, messages: messagesUnreadCount \}\}/);
  assert.match(home, /kj-header-bell-badge/, "unread notifications are counted on the header bell");
  assert.match(home, /\{mobileLayout && <MobileServicesFooter \/>\}\n<MarketplaceFooter\b/);
});
test("seasonal promotions that are not running are left out instead of shown disabled", () => {
  const home = read("src/app/HomePageClient.tsx");
  for (const key of ["black-friday", "christmas"]) assert.match(home, new RegExp(`\\{activeFeaturedSeasonalKey === "${key}" && <button type="button" className="campaign-deal-tile campaign-deal-${key}"`));
  assert.doesNotMatch(home, /campaign-deal-tile[^>]*disabled=\{activeFeaturedSeasonalKey/);
});
