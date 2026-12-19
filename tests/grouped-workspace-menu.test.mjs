import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const home = readFileSync(new URL("../src/app/HomePageClient.tsx", import.meta.url), "utf8");
const sharedMenu = readFileSync(new URL("../src/components/WorkspaceMenuContent.tsx", import.meta.url), "utf8");
const sharedHeader = readFileSync(new URL("../src/components/WorkspaceMenuHeader.tsx", import.meta.url), "utf8");
const globalMenu = readFileSync(new URL("../src/components/GlobalWorkspaceMenu.tsx", import.meta.url), "utf8");
const styles = readFileSync(new URL("../src/app/workspace-menu-groups.css", import.meta.url), "utf8");
const securityStyles = readFileSync(new URL("../src/app/workspace-menu-security.css", import.meta.url), "utf8");
const layout = readFileSync(new URL("../src/app/layout.tsx", import.meta.url), "utf8");

test("homepage and internal pages render the same shared workspace feature component", () => {
  assert.match(home, /<WorkspaceMenuContent onNavigate=/);
  assert.match(globalMenu, /<WorkspaceMenuContent onNavigate=/);
  assert.match(home, /<WorkspaceMenuHeader onClose=/);
  assert.match(globalMenu, /<WorkspaceMenuHeader/);
  assert.match(sharedHeader, /className="workspace-menu-heading"/);
  for (const category of ["My Account", "Ads & promotions", "Privacy & Security", "Settings & Accessibility"]) {
    assert.ok(sharedMenu.includes(`title: "${category}"`), `shared menu should include ${category}`);
  }
  for (const feature of ["Saved items", "Track my orders", "Language preferences"]) {
    assert.ok(sharedMenu.includes(`label: "${feature}"`), `shared menu should include ${feature}`);
  }
});

test("shared workspace menu remains a single scrollable list without submenu arrows or the retired Listings group", () => {
  assert.match(sharedMenu, /workspace-menu-content/);
  assert.match(sharedMenu, /workspace-menu-category/);
  assert.doesNotMatch(sharedMenu, /Browse listings|Become a vendor|Vendor workspace|ChevronRight|workspace-menu-submenu/);
  assert.doesNotMatch(sharedMenu, /title: "Listings"|title: "Messages"/);
  assert.match(styles, /\.workspace-menu-content\s*\{[\s\S]*?overflow-y:\s*auto/);
  assert.match(styles, /\.workspace-menu-category-items/);
});

test("homepage and internal hamburger controls share the same class and dimensions", () => {
  assert.match(home, /className="icon-button workspace-menu-toggle global-workspace-toggle"/);
  assert.match(globalMenu, /className="global-workspace-toggle"/);
  assert.match(styles, /\.header-main \.workspace-menu-toggle\.global-workspace-toggle/);
  assert.match(styles, /\.global-workspace \.global-workspace-toggle/);
  assert.match(styles, /width: 42px !important/);
  assert.match(styles, /height: 42px !important/);
  assert.match(styles, /width: 22px !important/);
  assert.match(securityStyles, /width:42px!important/);
});

test("grouped workspace styles load after the existing global styles", () => {
  assert.match(layout, /import "\.\/square-header-rails\.css";\s*import "\.\/workspace-menu-groups\.css";/);
});
