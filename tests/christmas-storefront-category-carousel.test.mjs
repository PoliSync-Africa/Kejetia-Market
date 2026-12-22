import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const home = readFileSync(new URL("../src/app/HomePageClient.tsx", import.meta.url), "utf8");
const styles = readFileSync(new URL("../src/app/premium-interface-polish.css", import.meta.url), "utf8");

test("Christmas wishes replace the storefront SEO heading directly beneath the category carousel", () => {
  assert.match(home, /className="kj-christmas-wishes-banner"/);
  assert.match(home, /Merry Christmas from Kejetia Online Mall!/);
  assert.match(home, /Wishing you joy, peace and wonderful finds this festive season\./);
  assert.match(home, /className="kj-christmas-santa" role="img" aria-label="Santa Claus">🎅/);
  assert.match(home, /className="kj-christmas-diving-fish"/);
  assert.doesNotMatch(home, /key="kejetia-christmas-wish"/);
  const categoryEnd = home.indexOf('className="category-rail"');
  const wishes = home.indexOf('className="kj-christmas-wishes-banner"');
  const campaignLayout = home.indexOf('className="homepage-campaign-layout"');
  assert.ok(categoryEnd >= 0 && wishes > categoryEnd && wishes < campaignLayout, "Christmas wishes should appear after the category carousel and before campaigns");
  assert.match(styles, /\.kj-christmas-wishes-banner[\s\S]*?background/);
  assert.match(styles, /@keyframes kj-christmas-fish-dive/);
  assert.match(styles, /prefers-reduced-motion: reduce[\s\S]*?kj-christmas-diving-fish/);
});

test("desktop category carousel uses smaller cards and images while retaining horizontal scrolling", () => {
  assert.match(home, /className="category-rail-track"/);
  assert.match(styles, /@media \(min-width: 761px\)[\s\S]*?\.category-rail-card[\s\S]*?flex: 0 0 104px !important/);
  assert.match(styles, /\.category-rail-photo,[\s\S]*?width: 42px !important/);
  assert.match(styles, /\.category-rail-track[\s\S]*?overflow-x: auto !important/);
});
