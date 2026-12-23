import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const read = (path) => readFileSync(resolve(root, path), "utf8");

test("Jobs header groups its menu and single-line Kejetia Online Mall brand", () => {
  const page = read("src/app/jobs/page.tsx");
  const css = read("src/app/jobs/jobs-modern.css");
  assert.match(page, /className="jobs-header-brand-group"/);
  assert.match(page, /<span>Kejetia Online Mall<\/span>/);
  assert.doesNotMatch(page, /alt="KEJETIA MARKET ONLINE SHOPPING MALL"/);
  assert.match(css, /grid-template-columns:minmax\(250px,auto\) minmax\(220px,1fr\) auto/);
  assert.match(css, /\.jobs-mall-brand span\{display:block!important;white-space:nowrap!important/);
});

test("Jobs header language, support, notifications, messages and profile controls have real destinations or actions", () => {
  const page = read("src/app/jobs/page.tsx");
  const css = read("src/app/jobs/jobs-modern.css");
  for (const text of ["Choose language", "Choose language", "kejetia:language-change", "Help centre", "Contact support", "Notifications", 'href="/messages"', "Account &amp; profile", "Sign in / Create account"]) {
    assert.ok(page.includes(text), `expected header control behavior or destination: ${text}`);
  }
  assert.match(page, /document\.addEventListener\("pointerdown", closeOutside\)/);
  assert.match(page, /document\.addEventListener\("keydown", closeOnEscape\)/);
  assert.match(css, /\.jobs-header-popover/);
  assert.match(css, /@media\(max-width:760px\)[\s\S]*\.jobs-mall-header-links \.jobs-header-action-wrap\{display:flex!important\}/);
});
