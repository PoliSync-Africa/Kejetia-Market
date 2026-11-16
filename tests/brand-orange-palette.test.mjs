import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const read = (path) => readFileSync(new URL(path, import.meta.url), "utf8");
const globals = read("../src/app/globals.css");
const storefront = read("../src/app/pro-storefront.css");
const brandLockup = read("../src/app/kejetia-brand-lockup.css");
const footer = read("../src/app/footer-fixes.css");
const account = read("../src/app/account/page.tsx");
const signup = read("../src/app/signup/page.tsx");
const advertiserSignup = read("../src/app/advertiser/signup/page.tsx");
const errorPage = read("../src/app/error.tsx");
const layout = read("../src/app/layout.tsx");
const sellerConfirmationEmail = read("../src/lib/seller-confirmation-email.ts");

test("brand palette defines one shared orange and accessible action variants", () => {
  assert.match(globals, /--brand-orange:#ff6a00;/i);
  assert.match(globals, /--brand-orange-contrast:#c44700;/i);
  assert.match(globals, /--brand-orange-hover:#e85d00;/i);
  assert.match(globals, /--orange:\s*var\(--brand-orange\)/i);
  assert.match(globals, /--market-orange:\s*var\(--brand-orange\)/i);
  assert.match(storefront, /--pro-orange:\s*var\(--brand-orange\)/i);
  assert.match(storefront, /--pro-orange-dark:\s*var\(--brand-orange-contrast\)/i);
  assert.doesNotMatch(storefront, /--pro-orange(?:-dark)?:\s*#(?:f07816|ff6a00|bd4b08|983b05)/i);
  assert.doesNotMatch(brandLockup, /--pro-orange(?:-dark)?:\s*#/i);
});

test("account, registration, error, and footer accents consume the shared palette", () => {
  assert.match(account, /var\(--brand-orange-contrast\)/);
  assert.match(signup, /var\(--brand-orange-contrast\)/);
  assert.match(signup, /var\(--brand-orange-tint\)/);
  assert.match(advertiserSignup, /var\(--brand-orange-contrast\)/);
  assert.match(errorPage, /background: "var\(--brand-orange-contrast\)"/);
  assert.match(footer, /color: var\(--brand-orange\)/);
  // The browser theme-color metadata requires a literal color and stays aligned with the palette.
  assert.match(layout, /themeColor:\s*"#FF6A00"/);
});

test("legacy duplicate orange literals are absent from the primary brand stylesheets", () => {
  const brandStyles = [globals, storefront, brandLockup, footer].join("\n");
  assert.doesNotMatch(brandStyles, /#(?:e05700|ee7623|f07822|ff6500|bd4b08|983b05)\b/i);
});


test("primary actions use the shared accessible orange across web and mobile surfaces", () => {
  assert.match(storefront, /Final cross-platform action palette/);
  const finalPalette = storefront.slice(storefront.indexOf("Final cross-platform action palette"));
  assert.match(finalPalette, /:is\(\.button-primary/);
  assert.match(finalPalette, /background-color: var\(--brand-orange\) !important;/);
  assert.match(finalPalette, /background-color: var\(--brand-orange-hover\) !important;/);
  assert.match(finalPalette, /!important/);
  assert.match(storefront, /accent-color: var\(--brand-orange-contrast\)/);
  assert.match(sellerConfirmationEmail, /background:#ff6a00;color:#171717/i);
  assert.match(sellerConfirmationEmail, /background:#c44700;border-radius:9px;color:#ffffff/i);
  assert.doesNotMatch(sellerConfirmationEmail, /#f97316|#c2410c/i);
});


test("primary actions use the shared accessible orange across web and mobile surfaces", () => {
  assert.match(storefront, /Final cross-platform action palette/);
  const finalPalette = storefront.slice(storefront.indexOf(":is(.button-primary"));
  assert.match(finalPalette, /:is\(\.button-primary/);
  assert.match(finalPalette, /background-color: var\(--brand-orange-contrast\);/);
  assert.match(finalPalette, /background-color: var\(--brand-orange-hover\);/);
  assert.doesNotMatch(finalPalette.replace(/\/\*[\s\S]*?\*\//g, ""), /!important/);
  assert.match(storefront, /accent-color: var\(--brand-orange-contrast\)/);
  assert.match(sellerConfirmationEmail, /background:#f07816;color:#202a24/i);
  assert.match(sellerConfirmationEmail, /background:#c44700;border-radius:9px;color:#ffffff/i);
  assert.doesNotMatch(sellerConfirmationEmail, /#f97316|#c2410c/i);
});
