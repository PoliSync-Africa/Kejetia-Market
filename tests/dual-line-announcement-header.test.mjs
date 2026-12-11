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
  assert.match(finalRules, /market-announcement-lane-primary \.market-announcement-promo-copy\s*\{[\s\S]*?flex-flow: row nowrap !important/);
  assert.match(finalRules, /market-announcement-service-item\s*\{[\s\S]*?display: grid !important;[\s\S]*?grid-template-columns: 16px max-content minmax\(0, 1fr\) max-content/);
  assert.match(finalRules, /market-announcement-service-item\s*\{[\s\S]*?height: 40px !important;[\s\S]*?overflow: hidden !important/);
  assert.match(finalRules, /market-announcement-service-detail\s*\{[\s\S]*?text-overflow: ellipsis !important/);
  assert.match(finalRules, /@media \(max-width: 760px\)/);
  assert.match(finalRules, /@media \(prefers-reduced-motion: reduce\)/);
  // Product-card CSS may append additional reduced-motion blocks after these header rules.
  // Search from the first reduced-motion section so the announcement-specific rules remain covered.
  const reducedMotion = finalRules.slice(finalRules.indexOf("@media (prefers-reduced-motion: reduce)"));
  assert.match(reducedMotion, /market-announcement-carousel\s*\{[\s\S]*?height: auto !important;[\s\S]*?overflow: visible !important/);
  assert.match(reducedMotion, /market-announcement-service-viewport\s*\{[\s\S]*?height: auto !important;[\s\S]*?overflow: visible !important/);
  assert.match(reducedMotion, /market-announcement-service-track\s*\{[\s\S]*?animation: none !important;[\s\S]*?transform: none !important;[\s\S]*?overflow: visible !important/);
  assert.match(reducedMotion, /market-announcement-service-item\s*\{[\s\S]*?max-height: none !important;[\s\S]*?overflow: visible !important/);
  assert.match(reducedMotion, /market-announcement-service-item\s*\{[\s\S]*?grid-template-columns: 16px max-content minmax\(0, 1fr\) max-content max-content/);
});


test("compact black service announcement lane matches the orange lane height without clipping ticker rows", async () => {
  const css = await readFile(new URL("../src/app/premium-interface-polish.css", import.meta.url), "utf8");
  const restoreRules = css.slice(css.lastIndexOf("Restore the black services announcement lane"));
  assert.match(restoreRules, /market-announcement-carousel\s*\{[\s\S]*?height: 56px !important/);
  assert.match(restoreRules, /market-announcement-lane-primary,[\s\S]*?market-announcement-lane-services\s*\{[\s\S]*?height: 28px !important/);
  assert.match(restoreRules, /market-announcement-service-viewport\s*\{[\s\S]*?height: 28px !important/);
  assert.match(restoreRules, /market-announcement-service-item\s*\{[\s\S]*?height: 28px !important[\s\S]*?overflow: hidden !important/);
});
