import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const homePage = readFileSync(new URL("../src/app/HomePageClient.tsx", import.meta.url), "utf8");
const workspacePage = readFileSync(new URL("../src/app/workspace/page.tsx", import.meta.url), "utf8");

test("saved-items links open the actual saved-items panel", () => {
  assert.match(workspacePage, /href:\s*"\/?\?saved=1"/);
  assert.match(homePage, /params\.get\("saved"\) === "1"/);
  assert.match(homePage, /setSavedOpen\(true\)/);
  assert.match(homePage, /\{t\("savedItems"\)\} \(\{wishlist\.length\}\)/);
});

test("header workspace menu opens the simplified workspace while saved items remain available there", () => {
  const menuStart = homePage.indexOf('id="homepage-workspace-menu"');
  const menuEnd = homePage.indexOf('<div className="workspace-menu-footer">', menuStart);
  assert.notEqual(menuStart, -1, "workspace menu should exist");
  assert.notEqual(menuEnd, -1, "workspace menu footer should exist");
  const menu = homePage.slice(menuStart, menuEnd);
  assert.match(homePage, /<Link href="\/workspace"/);
  assert.match(homePage, /Open workspace overview/);
  assert.match(menu, /Saved items/);
  assert.match(menu, /Track my orders/);
  assert.doesNotMatch(menu, /Categories|Profile & account management/);
  assert.match(workspacePage, /href:\s*"\/?\?saved=1"/);
});
