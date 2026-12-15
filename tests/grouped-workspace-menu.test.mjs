import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const home = readFileSync(new URL("../src/app/HomePageClient.tsx", import.meta.url), "utf8");
const styles = readFileSync(new URL("../src/app/workspace-menu-groups.css", import.meta.url), "utf8");
const layout = readFileSync(new URL("../src/app/layout.tsx", import.meta.url), "utf8");

test("hamburger opens grouped workspace categories instead of a single Open workspace link", () => {
  assert.match(home, /My Account/);
  assert.match(home, /Listings/);
  assert.match(home, /Orders &amp; Messages|Orders & Messages/);
  assert.match(home, /Business/);
  assert.match(home, /Payments/);
  assert.match(home, /Promotions/);
  assert.match(home, /Support/);
  assert.match(home, /Privacy/);
  assert.match(home, /Settings/);
  assert.doesNotMatch(home, /workspace-menu-intro/);
});

test("workspace groups expose submenu choices by pointer hover and keyboard focus", () => {
  assert.match(home, /onMouseEnter=\{\(\) => setActiveWorkspaceGroup\(/);
  assert.match(home, /onFocus=\{\(\) => setActiveWorkspaceGroup\(/);
  assert.match(home, /workspace-menu-submenu/);
  assert.match(home, /aria-expanded=\{activeWorkspaceGroup === group\.id\}/);
});

test("workspace submenu remains usable on narrow screens and does not require hover", () => {
  assert.match(styles, /@media\s*\(max-width:\s*760px\)/);
  assert.match(styles, /\.workspace-menu-group\[data-active="true"\]/);
  assert.match(styles, /\.workspace-menu-submenu/);
});

test("grouped menu styles load after the existing global styles", () => {
  assert.match(layout, /import "\.\/square-header-rails\.css";\s*import "\.\/workspace-menu-groups\.css";/);
});
