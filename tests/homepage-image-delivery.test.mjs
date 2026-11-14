import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

const homepage = await readFile(new URL("../src/app/HomePageClient.tsx", import.meta.url), "utf8");
const brandHeader = await readFile(new URL("../src/components/KejetiaBrandHeader.tsx", import.meta.url), "utf8");
const workspaceMenu = await readFile(new URL("../src/components/GlobalWorkspaceMenu.tsx", import.meta.url), "utf8");

test("homepage logo uses the Next.js image optimizer at its rendered size", () => {
  const start = homepage.indexOf('src="/kejetia-logo-square-512.png"');
  assert.notEqual(start, -1, "homepage logo should remain present");
  const block = homepage.slice(start, start + 300);
  assert.match(block, /sizes="74px"/);
  assert.match(block, /quality={65}/);
  assert.doesNotMatch(block, /\bunoptimized\b/);
});

test("global brand header logo uses responsive optimized delivery", () => {
  assert.match(brandHeader, /sizes="44px"/);
  assert.match(brandHeader, /quality={65}/);
  assert.doesNotMatch(brandHeader, /\bunoptimized\b/);
});

test("workspace menu logo uses responsive optimized delivery", () => {
  assert.match(workspaceMenu, /sizes="40px"/);
  assert.match(workspaceMenu, /quality={65}/);
  assert.doesNotMatch(workspaceMenu, /\bunoptimized\b/);
});

test("homepage Unsplash feature images define responsive sizes and lower quality", () => {
  assert.match(homepage, /alt="Bright modern retail shop"[^>]*sizes="\(max-width: 768px\) 90vw, 551px" quality={75}/);
  assert.match(homepage, /alt="Fresh market produce"[^>]*sizes="\(max-width: 768px\) 42vw, 215px" quality={70}/);
  assert.match(homepage, /alt="Minimal watch product"[^>]*sizes="\(max-width: 768px\) 45vw, 200px" quality={70}/);
});
