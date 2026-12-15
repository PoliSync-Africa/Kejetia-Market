import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const home = readFileSync(new URL("../src/app/HomePageClient.tsx", import.meta.url), "utf8");
const styles = readFileSync(new URL("../src/app/workspace-menu-groups.css", import.meta.url), "utf8");
const layout = readFileSync(new URL("../src/app/layout.tsx", import.meta.url), "utf8");

test("workspace menu shows the remaining grouped categories, without Messages or Support groups", () => {
  for (const category of ["My Account", "Listings", "Business", "Payments", "Promotions", "Privacy", "Settings"]) {
    assert.match(home, new RegExp(`label: "${category}"`));
  }
  assert.doesNotMatch(home, /label: "Orders & Messages"/);
  assert.doesNotMatch(home, /id: "orders"/);
  assert.doesNotMatch(home, /id: "support", label: "Support"/);
  assert.doesNotMatch(home, /workspace-menu-intro/);
});

test("Messages and Support remain available in the header", () => {
  assert.match(home, /className="header-action messages-header-action"/);
  assert.match(home, /className="header-action header-support-action"/);
  assert.match(home, /aria-label="Kejetia customer support"/);
});

test("workspace groups expose submenu choices by pointer hover and keyboard focus", () => {
  assert.match(home, /onMouseEnter=\{\(\) => setActiveWorkspaceGroup\(group\.id\)\}/);
  assert.match(home, /onFocus=\{\(\) => setActiveWorkspaceGroup\(group\.id\)\}/);
  assert.match(home, /workspace-menu-submenu/);
  assert.match(home, /aria-expanded=\{active\}/);
});

test("workspace submenu remains usable on narrow screens and does not require hover", () => {
  assert.match(styles, /@media\s*\(max-width:\s*760px\)/);
  assert.match(styles, /\.workspace-menu-group\[data-active="true"\]/);
  assert.match(styles, /\.workspace-menu-submenu/);
});

test("grouped menu styles load after the existing global styles", () => {
  assert.match(layout, /import "\.\/square-header-rails\.css";\s*import "\.\/workspace-menu-groups\.css";/);
});
