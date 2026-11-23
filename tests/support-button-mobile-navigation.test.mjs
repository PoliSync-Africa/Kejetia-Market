import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

const css = await readFile(new URL("../src/app/globals.css", import.meta.url), "utf8");
const support = await readFile(new URL("../src/components/SupportButton.tsx", import.meta.url), "utf8");

test("mobile WhatsApp control sits above the fixed bottom navigation", () => {
  assert.match(css, /@media \(max-width: 760px\)\s*\{[\s\S]*?html body a\.support-float\s*\{[\s\S]*?bottom: var\(--support-bottom, calc\(92px \+ env\(safe-area-inset-bottom, 0px\)\)\)/);
  assert.match(css, /\.mobile-bottom-nav\s*\{[\s\S]*?position:\s*fixed/i);
});

test("restored and dragged mobile positions reserve space for bottom navigation", () => {
  assert.match(support, /const bottomClearance = width <= 760 \? 120 : VIEWPORT_GAP;/);
  assert.match(support, /height - buttonHeight - bottomClearance/);
  assert.match(support, /setPosition\(clampPosition\(/);
});

test("drag-to-reposition persistence and desktop default placement remain available", () => {
  assert.match(support, /localStorage\.getItem\(POSITION_KEY\)/);
  assert.match(support, /localStorage\.setItem\(POSITION_KEY, JSON\.stringify\(snapped\)\)/);
  assert.match(css, /right: var\(--support-right, max\(14px, env\(safe-area-inset-right, 0px\)\)\) !important;/);
  assert.match(css, /bottom: var\(--support-bottom, calc\(16px \+ env\(safe-area-inset-bottom, 0px\)\)\) !important;/);
});
