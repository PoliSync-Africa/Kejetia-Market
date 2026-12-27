import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

test("homepage renders one category navigation implementation and no legacy More menu", async () => {
  const home = await readFile(new URL("../src/app/HomePageClient.tsx", import.meta.url), "utf8");

  assert.doesNotMatch(home, /className="storefront-primary-nav"/, "legacy primary category bar must be removed");
  assert.doesNotMatch(home, /className="all-categories-trigger"/, "legacy All Categories control must be removed");
  assert.doesNotMatch(home, /className="storefront-nav-more"/, "legacy More control must be removed");
  assert.equal((home.match(/className="kejetia-category-mega-trigger"/g) || []).length, 1, "there must be exactly one Categories mega-menu trigger");
  assert.doesNotMatch(home, /className="kejetia-category-links"/, "desktop quick links duplicate the Shop by Category carousel");
  assert.equal((home.match(/className="category-rail" aria-label="Shop by category"/g) || []).length, 1, "one Shop by Category carousel remains");
  const css = await readFile(new URL("../src/app/premium-interface-polish.css", import.meta.url), "utf8");
  assert.match(css, /kejetia-category-mega-trigger[\s\S]*?background: #F36F21 !important/);
});

test("the single mega-menu keeps every category available with an icon and category image hints", async () => {
  const home = await readFile(new URL("../src/app/HomePageClient.tsx", import.meta.url), "utf8");
  assert.match(home, /\{categories\.map\(\(category\)\s*=>\s*\{/);
  assert.match(home, /const CategoryIcon = iconMap\[category\.icon\] \|\| ShoppingBag/);
  assert.match(home, /MEGA_MENU_IMAGE_HINTS/);
  assert.match(home, /kejetia-category-mega-menu/);
});

test("homepage category discovery controls open the current mega-menu instead of the removed legacy menu", async () => {
  const home = await readFile(new URL("../src/app/HomePageClient.tsx", import.meta.url), "utf8");

  assert.doesNotMatch(home, /setCategoryMenuOpen|categoryMenuOpen|categoryMenuRef|\.all-categories-wrap|#all-categories-menu/,
    "removed legacy category menu state and selectors must not remain");
  assert.match(home, /const openMegaCategoryMenu\s*=\s*\(\)\s*=>\s*\{/,
    "a shared action should open the current mega-menu");
  assert.doesNotMatch(home, /setCategoryMenuOpen\(true\);\s*document\.querySelector\("\.all-categories-wrap"\)/,
    "category discovery controls must not open the removed legacy menu");
  assert.equal((home.match(/onClick=\{openMegaCategoryMenu\}/g) || []).length, 2,
    "the header and filter sidebar category discovery controls must open the same current mega-menu");
  assert.match(home, /<button type="button" onClick=\{openMegaCategoryMenu\}>View all categories/, 
    "the visible View all categories control must open the current mega-menu");
});

test("category selection applies the selected category and catalogue matching ignores case", async () => {
  const home = await readFile(new URL("../src/app/HomePageClient.tsx", import.meta.url), "utf8");
  const api = await readFile(new URL("../src/app/api/products/route.ts", import.meta.url), "utf8");
  assert.ok(home.includes('onClick={() => applyMegaMenuSelection("", category.name)}'), "clicking a category must apply the filter");
  assert.ok(api.includes("const categoryValues = marketplaceCategoryAliases(category);"), "canonical categories must expand to supported legacy labels");
  assert.ok(api.includes('baseFilter.category = { $in: categoryValues.map((value) => new RegExp("^" + escapeRegex(value) + "$", "i")) };'), "category matching must be exact, case-insensitive, and preserve legacy listings");
});

test("category mega-menu is viewport-positioned and search header remains compact", async () => {
  const css = await readFile(new URL("../src/app/premium-interface-polish.css", import.meta.url), "utf8");
  assert.ok(css.includes("position: fixed !important; top: 112px !important;"), "category menu must escape parent clipping");
  assert.ok(css.includes("z-index: 2147483003 !important;"), "category menu must layer above overlays");
  assert.ok(css.includes("max-width: 600px !important; min-width: 160px !important; height: 38px !important;"), "search area must remain compact");
});


test("two announcement lanes stay fully visible and vertically centered above the compact header", async () => {
  const css = await readFile(new URL("../src/app/premium-interface-polish.css", import.meta.url), "utf8");
  assert.match(css, /announcement-lanes-layout-fix[\s\S]*?market-announcement-carousel[\s\S]*?height: 76px !important/,
    "the two-line announcement area must have a deliberate total height");
  assert.match(css, /announcement-lanes-layout-fix[\s\S]*?market-announcement-lane-services[\s\S]*?align-items: center !important/,
    "the black service announcement line must vertically center its content instead of clipping it at the bottom");
  assert.match(css, /announcement-lanes-layout-fix[\s\S]*?header-main\.container[\s\S]*?margin: 0 !important/,
    "the compact header must start directly below the two announcement lanes");
});

test("category bar keeps the Category wording on the orange trigger with accessible contrast", async () => {
  const home = await readFile(new URL("../src/app/HomePageClient.tsx", import.meta.url), "utf8");
  const css = await readFile(new URL("../src/app/compact-storefront-header.css", import.meta.url), "utf8");

  assert.equal(home.includes('className="kejetia-category-promo-label">Category</span>'), false,
    "remove the duplicate Category label from the grey-bar promo row");
  assert.equal(home.includes('className="kejetia-category-mega-trigger"') && home.includes("<span>Categories</span>"), true,
    "keep the category wording on the orange trigger");
  const contrastRules = css.slice(css.lastIndexOf("Final contrast authority"));
  assert.ok(contrastRules.includes("color: #202124 !important"), "category trigger text and icon must use contrast-safe charcoal");
  assert.ok(contrastRules.includes("background: #F36F21 !important"), "category trigger must retain the orange background");
});


test("category menu hides its orange trigger while open and keeps View all visible", async () => {
  const home = await readFile(new URL("../src/app/HomePageClient.tsx", import.meta.url), "utf8");
  const css = await readFile(new URL("../src/app/kejetia-updates-20261220.css", import.meta.url), "utf8");

  assert.match(home, /className="kejetia-category-mega-trigger"[\s\S]*?aria-expanded=\{megaMenuOpen\}/,
    "the category trigger must expose the open state accessibly");
  assert.match(home, /className="kejetia-category-view-all"[\s\S]*?View all/,
    "the category content panel must retain its View all action");
  assert.match(css, /kejetia-category-mega-trigger\[aria-expanded="true"\][\s\S]*?visibility: hidden !important/,
    "hide the orange category trigger while its contents are open");
  assert.match(css, /kejetia-category-mega-heading[\s\S]*?display: flex !important[\s\S]*?justify-content: space-between !important/,
    "reserve a stable heading row for the View all action");
  assert.match(css, /kejetia-category-view-all[\s\S]*?min-width: max-content !important[\s\S]*?visibility: visible !important/,
    "keep View all visible and prevent its label from wrapping or collapsing");
});
