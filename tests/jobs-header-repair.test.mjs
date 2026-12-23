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
  assert.match(page, /className="[^"]*\\bjobs-header-brand-group\\b/);
  assert.match(page, /alt="KEJETIA MARKET ONLINE SHOPPING MALL"/);
  assert.match(page, /className="jobs-header-menu-button"/);
  assert.match(page, /aria-controls="jobs-workspace-menu"/);
  assert.match(page, /jobs-filter-apply/);
  assert.match(page, /setCategoryFilter\("all"\)/);
  assert.match(page, /Find great opportunities across Ghana/);
  assert.match(page, /Join thousands of professionals today!/);
  assert.match(css, /grid-template-columns:42px 150px minmax\\(220px,1fr\\) auto auto!important/);
  assert.match(css, /jobs-header-menu-button/);
  assert.match(css, /jobs-filter-popover/);
  assert.match(css, /@media\\(max-width:640px\\)/);
});

test("Jobs header language, support, notifications, messages and profile controls have real destinations or actions", () => {
  const page = read("src/app/jobs/page.tsx");
  const css = read("src/app/jobs/jobs-modern.css");
  for (const text of ["Choose language", "kejetia:language-change", "Help centre", "Contact support", "Notifications", 'href={signedIn === true ? "/messages" : "/account?returnTo=%2Fmessages"}', 'href="/account?returnTo=%2Faccount%3Fsection%3Dprofile&authReason=profile"', 'aria-label={signedIn === true ? "Profile" : "Sign in"}']) {
    assert.ok(page.includes(text), `expected header control behavior or destination: ${text}`);
  }
  assert.match(page, /document\.addEventListener\("pointerdown", closeOutside\)/);
  assert.match(page, /document\.addEventListener\("keydown", closeOnEscape\)/);
  assert.match(css, /\.jobs-header-popover/);
  assert.match(css, /@media\(max-width:640px\)[\s\S]*\.jobs-page \.jobs-mall-header-links\{grid-column:1!important;grid-row:3!important/);
});
