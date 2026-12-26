import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";

const layout = readFileSync(new URL("../src/app/layout.tsx", import.meta.url), "utf8");
const styles = readFileSync(new URL("../src/app/seller-registration-responsive.css", import.meta.url), "utf8");
const wizard = readFileSync(new URL("../src/app/seller/onboarding/page.tsx", import.meta.url), "utf8");
const globals = readFileSync(new URL("../src/app/globals.css", import.meta.url), "utf8");
const account = readFileSync(new URL("../src/app/account/page.tsx", import.meta.url), "utf8");
const advertiser = readFileSync(new URL("../src/app/advertiser/signup/page.tsx", import.meta.url), "utf8");
const signup = readFileSync(new URL("../src/app/api/auth/signup/route.ts", import.meta.url), "utf8");

test("seller registration responsive styles are scoped to the onboarding route", () => {
  assert.match(layout, /import "\.\/platform-typography\.css";/);
  assert.doesNotMatch(layout, /seller-registration-responsive\.css/);
  assert.match(wizard, /import "\.\.\/\.\.\/seller-registration-responsive\.css";/);
  assert.match(styles, /@media \(max-width: 640px\)/);
  assert.match(styles, /@media \(max-width: 380px\)/);
  assert.match(styles, /input:focus-visible/);
  assert.match(styles, /prefers-reduced-motion/);
});

test("seller onboarding is one screen with compact responsive optional-shop choices", () => {
  assert.doesNotMatch(wizard, /const STEPS = \[/);
  assert.doesNotMatch(wizard, /const stepPercent/);
  assert.match(wizard, /Post without a shop/);
  assert.match(wizard, /Set up a shop \(optional\)/);
  assert.match(wizard, /seller-onboarding-choice/);
  assert.match(wizard, /Use one phone number for both calls and WhatsApp/);
  assert.match(styles, /\.seller-onboarding-choice/);
  assert.match(styles, /#f26a21/);
});
test("seller age validation uses UTC calendar dates consistently", () => {
  assert.match(signup, /const todayUtc = new Date\(Date\.UTC\(today\.getUTCFullYear\(\), today\.getUTCMonth\(\), today\.getUTCDate\(\)\)\)/);
  assert.match(signup, /todayUtc\.getUTCFullYear\(\) - birth\.getUTCFullYear\(\)/);
});

test("wallpaper-backed authentication pages use the preview orange without text highlights", () => {
  assert.match(globals, /\.account-auth-wallpaper \.account-intro h1/);
  assert.doesNotMatch(globals, /linear-gradient\(transparent 12%, #ffedcf 12%, #ffedcf 92%, transparent 92%\)/);
  assert.match(globals, /\.account-auth-wallpaper a:focus-visible/);
  assert.match(account, /account-auth-wallpaper/);
  assert.match(advertiser, /<main className="[^"]*\bapp-page\b[^"]*\baccount-auth-wallpaper\b[^"]*">/);
  assert.match(globals, /\.advertiser-signup-card \.advertiser-policy-links a/);
  assert.doesNotMatch(wizard, /seller-registration-highlight/);
  assert.match(globals, /--auth-preview-orange:\s*var\(--brand-orange-contrast\)/);
  assert.match(globals, /background: transparent !important/);
});


test("vendor registration wallpaper uses regular-weight bright white overlay text", () => {
  assert.match(styles, /\.app-page\.account-auth-wallpaper\.seller-registration-wallpaper \.seller-registration-heading h1/);
  assert.match(styles, /color: #fff !important;/);
  assert.match(styles, /font-weight: 400 !important;/);
  assert.match(styles, /text-shadow: 0 2px 5px rgba\(0, 0, 0, 0\.82\)/);
  assert.match(styles, /text-decoration-color: rgba\(255, 255, 255, 0\.95\) !important/);
});
