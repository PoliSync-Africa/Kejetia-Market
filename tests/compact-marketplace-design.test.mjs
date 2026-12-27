import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const read = (path) => readFileSync(new URL(path, import.meta.url), "utf8");

test("subscription choices are compact four-column cards on desktop and remain readable responsively", () => {
  const css = read("../src/components/VendorSubscriptionPanel.css");
  assert.match(css, /grid-template-columns:\s*repeat\(4,\s*minmax\(0,\s*1fr\)\)/);
  assert.match(css, /@media\s*\(max-width:\s*1100px\)[\s\S]*?grid-template-columns:\s*repeat\(2,\s*minmax\(0,\s*1fr\)\)/);
  assert.match(css, /@media\s*\(max-width:\s*640px\)[\s\S]*?grid-template-columns:\s*minmax\(0,\s*1fr\)/);
  assert.match(css, /\.vendor-subscription-price\s*\{[^}]*font-size:\s*2[0-4]px/);
});

test("the shared platform visual refresh uses a compact readable type and control scale", () => {
  const css = read("../src/app/platform-compact-marketplace.css");
  assert.match(css, /--km-compact-body:\s*13px/);
  assert.match(css, /--km-compact-small:\s*11px/);
  assert.match(css, /--km-compact-heading:\s*22px/);
  assert.match(css, /prefers-reduced-motion:\s*reduce/);
  assert.match(css, /\.product-card/);
  assert.match(css, /\.header-main/);
});
