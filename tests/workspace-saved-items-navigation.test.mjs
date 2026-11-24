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

test("mobile workspace menu exposes saved items without category or profile shortcuts", () => {
  assert.match(homePage, /<Link href="\/\?saved=1" onClick=\{\(\) => \{[^}]*setMobileMenu\(false\);?[^}]*pinnedDropdownsRef\.current\.delete\("workspace"\);?[^}]*\}\}><Heart size=\{17\}\s*\/> \{t\("savedItems"\)\}<\/Link>/);
  assert.ok(homePage.includes('<Link href="/?saved=1" onClick={() => { setMobileMenu(false); pinnedDropdownsRef.current.delete("workspace"); }}><Heart size={17}/> {t("savedItems")}</Link>'));
  assert.match(homePage, /<Link href="\/\?saved=1" onClick=\{\(\) => (?:setMobileMenu\(false\)|closeDropdownByUser\("workspace", setMobileMenu\))\}><Heart size=\{17\}\/> \{t\("savedItems"\)\}<\/Link>/);
  assert.ok(!homePage.includes('<a href="#categories" onClick={() => setMobileMenu(false)}><Menu size={17}/> Categories</a>'));
  assert.ok(!homePage.includes('<Link href="/account" onClick={() => setMobileMenu(false)}><UserRound size={17}/> Profile & account management</Link>'));
});
