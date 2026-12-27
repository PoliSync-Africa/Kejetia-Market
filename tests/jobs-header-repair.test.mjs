import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const read = (path) => readFileSync(resolve(root, path), "utf8");

test("Jobs header mirrors storefront identity, menu, search and functional job filters", () => {
  const page = read("src/app/jobs/page.tsx");
  const css = read("src/app/jobs/jobs-modern.css");
  assert.ok(page.includes("jobs-header-brand-group"));
  assert.ok(page.includes('alt="KEJETIA MARKET ONLINE SHOPPING MALL"'));
  assert.match(page, /className="[^"]*\bjobs-header-menu-button\b/);
  assert.ok(page.includes('aria-controls="jobs-workspace-menu"'));
  assert.ok(page.includes("jobs-filter-apply"));
  assert.ok(page.includes('setCategoryFilter("all")'));
  assert.ok(page.includes("Find great opportunities across Ghana"));
  assert.ok(page.includes("Join thousands of professionals today!"));
  assert.ok(css.includes("grid-template-columns:42px 150px minmax(220px,1fr) auto auto!important"));
  assert.ok(css.includes("jobs-header-menu-button"));
  assert.ok(css.includes("jobs-filter-popover"));
  assert.ok(css.includes(".jobs-mall-header-links{grid-column:1/-1!important;grid-row:4!important"));
});

test("Jobs header language, support, notifications, messages and profile controls have real destinations or actions", () => {
  const page = read("src/app/jobs/page.tsx");
  const css = read("src/app/jobs/jobs-modern.css");
  const messagesLink = read("src/components/MarketplaceMessagesLink.tsx");
  const supportMenu = read("src/components/MarketplaceSupportMenu.tsx");
  for (const text of ["Choose language", "kejetia:language-change", "Support centre", "Email support", "Notifications", 'href="/account?returnTo=%2Faccount%3Fsection%3Dprofile&authReason=profile"', 'aria-label={signedIn === true ? (fullName || "Profile") : "Sign in"}']) {
    assert.ok(page.includes(text) || supportMenu.includes(text), `expected header control behavior or destination: ${text}`);
  }
  assert.ok(page.includes("<MarketplaceMessagesLink authenticated={signedIn === true}"));
  assert.ok(messagesLink.includes('authenticated ? "/messages" : "/account?returnTo=%2Fmessages"'));
  assert.match(page, /document\.addEventListener\("pointerdown", closeOutside\)/);
  assert.match(page, /document\.addEventListener\("keydown", closeOnEscape\)/);
  assert.match(css, /\.jobs-header-popover/);
  assert.ok(css.includes(".jobs-mall-header-links{grid-column:1/-1!important;grid-row:4!important"));
});
