import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const read = path => readFileSync(new URL(path, import.meta.url), "utf8");

test("buyer and advertiser registration use the shared stylesheet while selling uses the one-account flow", () => {
  const buyer = read("../src/app/signup/page.tsx");
  const sell = read("../src/app/sell/page.tsx");
  const legacyVendor = read("../src/app/seller/onboarding/page.tsx");
  const advertiser = read("../src/app/advertiser/signup/page.tsx");
  assert.match(buyer, /import "\.\.\/seller-registration-responsive\.css";/);
  assert.match(advertiser, /import "\.\.\/\.\.\/seller-registration-responsive\.css";/);
  assert.match(legacyVendor, /Set up a shop/);
  assert.match(legacyVendor, /Post without a shop/);
  assert.match(legacyVendor, /whatsappSameAsPhone/);
  assert.match(sell, /className="dashboard-card personal-ad-composer"/);
  assert.match(sell, /className="dashboard-card my-ads-panel"/);
  assert.match(advertiser, /advertiser-signup-page/);
});
test("registration polish standardizes cards, inputs, actions, and progress indicators", () => {
  const styles = read("../src/app/seller-registration-responsive.css");

  assert.match(styles, /Kejetia Online Mall — shared premium registration design/);
  assert.match(styles, /background: #ffffff !important/);
  assert.match(styles, /min-height: 48px !important/);
  assert.match(styles, /\.button\.button-primary/);
  assert.match(styles, /\.seller-stepper-item\.is-current/);
  assert.match(styles, /\.advertiser-step\.is-current/);
  assert.match(styles, /\[aria-label="Signup progress"\] ol > li\[aria-current="step"\]/);
});

test("registration forms retain accessible focus states and responsive reduced-motion handling", () => {
  const styles = read("../src/app/seller-registration-responsive.css");

  assert.match(styles, /focus-visible/);
  assert.match(styles, /@media \(max-width: 640px\)/);
  assert.match(styles, /@media \(prefers-reduced-motion: reduce\)/);
  assert.match(styles, /password-requirements/);
  const contrastOverrides = styles.slice(styles.lastIndexOf("Final contrast overrides for legacy !important styles"));
  assert.ok(contrastOverrides.includes("background: rgba(255, 255, 255, 0.96) !important;"));
  assert.ok(contrastOverrides.includes("backdrop-filter: none !important;"));
  assert.ok(contrastOverrides.includes(".app-page.account-auth-wallpaper.buyer-signup-page .buyer-signup-promo-title"));
  assert.ok(contrastOverrides.includes("color: #24211e !important;"));
  assert.ok(contrastOverrides.includes(".app-page.account-auth-wallpaper.buyer-signup-page .registration-footer"));
  assert.ok(contrastOverrides.includes("background: transparent !important;"));
  assert.ok(contrastOverrides.includes("color: #615c55 !important;"));
});

test("professional registration styles remain scoped to registration page wrappers", () => {
  const styles = read("../src/app/seller-registration-responsive.css");
  const start = styles.indexOf("Kejetia Online Mall — shared premium registration design");
  assert.notEqual(start, -1);
  const polish = styles.slice(start);

  assert.match(polish, /\.app-page\.account-auth-wallpaper\.seller-registration-wallpaper/);
  assert.match(polish, /\.buyer-signup-page/);
  assert.match(polish, /\.advertiser-signup-page/);
  assert.match(polish, /@media \(max-width: 640px\)/);
});
