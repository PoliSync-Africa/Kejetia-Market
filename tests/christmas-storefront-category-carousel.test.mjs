import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const home = readFileSync(new URL("../src/app/HomePageClient.tsx", import.meta.url), "utf8");
const styles = readFileSync(new URL("../src/app/premium-interface-polish.css", import.meta.url), "utf8");

test("Christmas greeting with Santa is included in the shared top announcement carousel", () => {
  assert.match(home, /className="market-announcement-carousel"/);
  assert.ok(home.indexOf('key="kejetia-christmas-wish"') < home.indexOf('activeAdCampaigns.filter(ad => ad.placement === "top_strip"'), "Christmas greeting should be the first announcement so visitors see it immediately");
  assert.match(home, /key="kejetia-christmas-wish"/);
  assert.match(home, /className="kj-christmas-santa" role="img" aria-label="Santa Claus">🎅/);
  assert.match(home, /Merry Christmas from Kejetia Online Mall!/);
  assert.match(styles, /\.kj-christmas-wish[\s\S]*?background: #F36F21 !important/);
  assert.match(styles, /@media \(max-width: 760px\)[\s\S]*?\.kj-christmas-wish/);
});

test("desktop category carousel uses smaller cards and images while retaining horizontal scrolling", () => {
  assert.match(home, /className="category-rail-track"/);
  assert.match(styles, /@media \(min-width: 761px\)[\s\S]*?\.category-rail-card[\s\S]*?flex: 0 0 104px !important/);
  assert.match(styles, /\.category-rail-photo,[\s\S]*?width: 42px !important/);
  assert.match(styles, /\.category-rail-track[\s\S]*?overflow-x: auto !important/);
});
