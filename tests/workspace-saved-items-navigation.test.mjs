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
  const menuStart = homePage.indexOf('<div className="workspace-menu-panel workspace-menu-panel-grouped"');
  const menuEnd = homePage.indexOf("\\n            </div>}", menuStart);
  const menu = homePage.slice(menuStart, menuEnd);
  assert.match(menu, /href="\/workspace"/);
  assert.match(menu, /Open workspace/);
  assert.match(menu, /Saved items/);
  assert.match(menu, /Track my orders/);
  assert.doesNotMatch(menu, /Categories|Profile & account management/);
  assert.match(workspacePage, /href:\s*"\/?\?saved=1"/);
});
