import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

test("announcement strip is flat approved Kejetia orange without dark borders, shadows, or rounded edges", async () => {
  const styles = await readFile(new URL("../src/app/premium-interface-polish.css", import.meta.url), "utf8");
  const finalStyles = await readFile(new URL("../src/app/square-header-rails.css", import.meta.url), "utf8");
  const start = styles.lastIndexOf("Final edge-to-edge announcement strip override: approved orange only, no dark edge or curve.");
  assert.notEqual(start, -1, "final edge-to-edge announcement override should exist");
  const sizingStart = styles.lastIndexOf("Final announcement sizing and square top edge: +5% height, no curves.");
  assert.notEqual(sizingStart, -1, "final announcement sizing override should exist");
  const sizing = styles.slice(sizingStart);
  assert.match(sizing, /market-announcement-carousel\s*\{[\s\S]*?height: 56\.7px !important;[\s\S]*?max-height: 56\.7px !important/);
  assert.match(sizing, /market-announcement-carousel,[\s\S]*?border-radius: 0 !important;[\s\S]*?border-top-left-radius: 0 !important;[\s\S]*?border-top-right-radius: 0 !important/);
  assert.match(sizing, /@media \(max-width: 760px\)[\s\S]*?height: 52\.5px !important/);
  const finalStrip = styles.slice(start);
  assert.match(finalStrip, /\.market-announcement-carousel\s*\{[\s\S]*?background: #F36F21 !important;[\s\S]*?border: 0 !important;[\s\S]*?border-radius: 0 !important;[\s\S]*?box-shadow: none !important/);
  assert.match(finalStrip, /\.market-announcement-lane-primary,[\s\S]*?background: #F36F21 !important;[\s\S]*?border-radius: 0 !important;[\s\S]*?box-shadow: none !important/);
  assert.match(finalStrip, /market-announcement-carousel::before[\s\S]*?content: none !important;[\s\S]*?display: none !important/);
  assert.match(finalStyles, /market-announcement-promo-copy small,[\s\S]*?color: var\(--storefront-charcoal\) !important;/);
  const premiumLaneStart = styles.lastIndexOf("Premium second announcement lane: black surface, white copy, subtle white dividers.");
  assert.notEqual(premiumLaneStart, -1, "premium black service-lane override should exist");
  const premiumLane = styles.slice(premiumLaneStart);
  assert.match(premiumLane, /market-announcement-lane-services,[\s\S]*?background: #111111 !important;[\s\S]*?color: #FFFFFF !important/);
  assert.match(premiumLane, /market-announcement-service-item strong,[\s\S]*?color: #FFFFFF !important/);
  assert.match(premiumLane, /market-announcement-service-detail[\s\S]*?border-left-color: rgba\(255,255,255,\.24\) !important/);
  assert.match(premiumLane, /market-announcement-service-action[\s\S]*?color: #FFFFFF !important/);
  assert.match(premiumLane, /market-announcement-service-item > svg[\s\S]*?color: #F36F21 !important/);
});

test("floating WhatsApp support label stays hidden until requested and remains contrast-safe", async () => {
  const styles = await readFile(new URL("../src/app/globals.css", import.meta.url), "utf8");
  assert.match(styles, /html body a\.support-float \.support-float-label\s*\{[^}]*background:\s*#103d30\s*!important;[^}]*color:\s*#ffffff\s*!important;[^}]*opacity:\s*0\s*!important;[^}]*visibility:\s*hidden\s*!important;/i);
});


test("reduced-motion users can access all service actions without an animated clipped ticker", async () => {
  const styles = await readFile(new URL("../src/app/premium-interface-polish.css", import.meta.url), "utf8");
  const reducedMotionStart = styles.lastIndexOf("Accessible static fallback: reduced-motion users must be able to reach every service action.");
  assert.notEqual(reducedMotionStart, -1, "accessible reduced-motion fallback should exist");
  const reducedMotion = styles.slice(reducedMotionStart);
  assert.match(reducedMotion, /@media \(prefers-reduced-motion: reduce\)/);
  assert.match(reducedMotion, /market-announcement-carousel\s*\{[\s\S]*?height: auto !important;[\s\S]*?overflow: visible !important/);
  assert.match(reducedMotion, /market-announcement-service-viewport\s*\{[\s\S]*?overflow-x: auto !important/);
  assert.match(reducedMotion, /market-announcement-service-track\s*\{[\s\S]*?animation: none !important;[\s\S]*?transform: none !important/);
  assert.match(reducedMotion, /market-announcement-service-clone\s*\{[\s\S]*?display: none !important/);
  assert.match(reducedMotion, /market-announcement-service-action\s*\{[\s\S]*?pointer-events: auto !important/);
});
