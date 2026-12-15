import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const css = readFileSync(new URL("../src/app/storefront-header-control-refinement.css", import.meta.url), "utf8");
const layout = readFileSync(new URL("../src/app/layout.tsx", import.meta.url), "utf8");

test("workspace hamburger has softly rounded rather than square corners", () => {
  assert.match(css, /workspace-menu-toggle\s*\{[^}]*border-radius:\s*8px !important/s);
});

test("AI search has a rounded container and compact interior controls", () => {
  assert.match(css, /search-bar\.kejetia-ai-search-bar\s*\{[^}]*border-radius:\s*999px !important/s);
  assert.match(css, /search-add-button\s*\{[^}]*width:\s*28px !important;[^}]*height:\s*28px !important/s);
  assert.match(css, /search-microphone-button\s*\{[^}]*width:\s*28px !important;[^}]*height:\s*28px !important/s);
  assert.match(css, /search-submit-icon\s*\{[^}]*width:\s*28px !important;[^}]*height:\s*28px !important/s);
  assert.match(css, /search-submit-icon svg\s*\{[^}]*width:\s*14px !important;[^}]*height:\s*14px !important/s);
  assert.match(css, /search-submit-icon\.kejetia-ai-submit\s*\{[^}]*margin-inline:\s*5px !important/s);
});

test("language follows Filter and precedes Messages, Notifications, and Sign in", () => {
  assert.match(css, /storefront-language-wrap\s*\{\s*order:\s*0 !important/);
  assert.match(css, /header-actions > \.header-action\s*\{\s*order:\s*1 !important/);
  assert.match(css, /header-actions > \.notification-wrap\s*\{\s*order:\s*2 !important/);
  assert.match(css, /header-actions > \.account-switcher-wrap\s*\{\s*order:\s*3 !important/);
});

test("refinement stylesheet is imported after the compact header stylesheet", () => {
  assert.match(layout, /import "\.\/compact-storefront-header\.css";\s*import "\.\/storefront-header-control-refinement\.css";/);
});
