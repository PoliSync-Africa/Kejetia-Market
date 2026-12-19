import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { isHomeHeroSwipe } from "../src/lib/carousel-swipe.mjs";

const home = readFileSync(new URL("../src/app/HomePageClient.tsx", import.meta.url), "utf8");

test("a clear sideways drag moves the main carousel", () => {
  assert.equal(isHomeHeroSwipe(-60, 5), true);
  assert.equal(isHomeHeroSwipe(60, -10), true);
});

test("a tap, a short nudge or a vertical scroll does not move the main carousel", () => {
  assert.equal(isHomeHeroSwipe(0, 0), false);
  assert.equal(isHomeHeroSwipe(-39, 0), false);
  assert.equal(isHomeHeroSwipe(50, 60), false);
  assert.equal(isHomeHeroSwipe(Number.NaN, 0), false);
});

test("the main carousel is moved by hand and has no arrow buttons", () => {
  const start = home.indexOf('className="fresh-home-hero"');
  const hero = home.slice(start, home.indexOf("</section>", start));
  assert.match(hero, /onPointerUp=/);
  assert.match(hero, /isHomeHeroSwipe\(deltaX, event\.clientY - drag\.startY\)/);
  assert.doesNotMatch(hero, /aria-label="(Previous|Next)/);
});

test("phones and larger screens each show exactly one category row under the main carousel", () => {
  assert.match(home, /\{mobileLayout \? <MobileCategoryRail [^\n]+ :\n\s+<section className="category-rail"/);
  assert.equal((home.match(/<MobileCategoryRail /g) || []).length, 1);
  assert.equal((home.match(/className="category-rail"/g) || []).length, 1);
});
