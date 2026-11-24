import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

test("announcement header is a full-width orange marquee over a premium black service ticker", async () => {
  const css = await readFile(new URL("../src/app/premium-interface-polish.css", import.meta.url), "utf8");
  const finalRules = css.slice(css.lastIndexOf("Final approved dual-line announcement header"));
  assert.match(finalRules, /market-announcement-carousel\s*\{[\s\S]*?flex-direction: column !important;[\s\S]*?height: 80px !important/);
  assert.match(finalRules, /market-announcement-lane-primary,[\s\S]*?background: #FF5A00 !important/);
  assert.match(finalRules, /market-announcement-marquee-track\s*\{[\s\S]*?animation: kejetia-announcement-marquee-left 72s linear infinite/);
  assert.match(finalRules, /market-announcement-lane-services \{ background: #111111 !important; color: #FFFFFF !important;/);
  assert.match(finalRules, /market-announcement-service-track\s*\{[\s\S]*?animation: kejetia-service-ticker-down 28s linear infinite/);
  assert.match(finalRules, /market-announcement-service-item > svg[\s\S]*?color: #FF5A00 !important/);
  assert.match(finalRules, /market-announcement-service-item strong,[\s\S]*?color: #FFFFFF !important/);
  assert.match(finalRules, /@media \(max-width: 760px\)/);
  assert.match(finalRules, /@media \(prefers-reduced-motion: reduce\)/);
});
