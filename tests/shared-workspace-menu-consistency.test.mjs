import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const read = path => readFileSync(new URL(path, import.meta.url), "utf8");

test("homepage and internal workspace menus use the same shared feature content", () => {
  const homepage = read("../src/app/HomePageClient.tsx");
  const internal = read("../src/components/GlobalWorkspaceMenu.tsx");
  const shared = read("../src/components/WorkspaceMenuContent.tsx");
  const homepageHeader = read("../src/components/WorkspaceMenuHeader.tsx");
  assert.match(homepage, /WorkspaceMenuContent onNavigate=/);
  assert.match(homepage, /className="icon-button workspace-menu-toggle global-workspace-toggle"/);
  assert.match(internal, /WorkspaceMenuContent onNavigate=\{close\}/);
  for (const heading of ["My Account", "Ads & promotions", "Privacy & Security", "Settings & Accessibility"]) {
    assert.ok(shared.includes(heading), `shared workspace menu should include ${heading}`);
  }
  assert.doesNotMatch(shared, /workspace-menu-group-chevron|workspace-menu-submenu-chevron/);
  assert.match(internal, /\(accessMode === "super-admin" \|\| accessMode === "staff"\) && <div className="global-workspace-settings">/);
});

test("homepage and internal workspace hamburger controls use the same dimensions and appearance", () => {
  const styles = read("../src/app/workspace-menu-groups.css");
  assert.match(styles, /html body \.header-main \.workspace-menu-toggle,[\s\S]*?html body \.global-workspace \.global-workspace-toggle/);
  assert.match(styles, /flex: 0 0 42px !important;[\s\S]*?width: 42px !important;[\s\S]*?height: 42px !important;/);
  assert.match(styles, /border-radius: 8px !important;/);
  assert.match(styles, /background: #fff !important;[\s\S]*?color: #202a24 !important;/);
});
