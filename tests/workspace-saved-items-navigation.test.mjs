import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const homePage = readFileSync(new URL("../src/app/HomePageClient.tsx", import.meta.url), "utf8");
const workspacePage = readFileSync(new URL("../src/app/workspace/page.tsx", import.meta.url), "utf8");
const sharedMenu = readFileSync(new URL("../src/components/WorkspaceMenuContent.tsx", import.meta.url), "utf8");

test("saved-items links open the actual saved-items panel", () => {
  assert.ok(workspacePage.includes('href: "/?saved=1"'));
  assert.match(homePage, /params\.get\("saved"\) === "1"/);
  assert.match(homePage, /setSavedOpen\(true\)/);
  assert.match(homePage, /<div className="saved-panel-heading"><strong>\{t\("savedItems"\)\}<\/strong>/);
});

test("header workspace menu keeps saved items and order tracking without a workspace overview link", () => {
  const menuStart = homePage.indexOf('id="homepage-workspace-menu"');
  const menuEnd = homePage.indexOf('<Link className="brand brand-logo-link', menuStart);
  assert.notEqual(menuStart, -1, "workspace menu should exist");
  assert.notEqual(menuEnd, -1, "workspace menu should close before the brand");
  const menu = homePage.slice(menuStart, menuEnd);
  assert.match(menu, /<WorkspaceMenuContent onNavigate=/);
  assert.doesNotMatch(homePage, /Open workspace overview/);
  assert.equal(menu.includes('<Link href="/workspace"'), false, "workspace overview link should be absent");
  assert.match(sharedMenu, /label: "Saved items", href: "\/\?saved=1"/);
  assert.match(sharedMenu, /label: "Track my orders", href: "\/orders"/);
  assert.doesNotMatch(menu, /Categories|Profile & account management/);
  assert.doesNotMatch(menu, /label: "Listings"|Browse listings|Become a vendor|Vendor workspace/);
  assert.ok(workspacePage.includes('href: "/?saved=1"'));
});
