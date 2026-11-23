import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

function relativeLuminance(hex) {
  assert.match(hex, /^#[0-9a-f]{6}$/i);
  const channels = hex.slice(1).match(/.{2}/g).map((part) => parseInt(part, 16) / 255);
  const linear = channels.map((value) =>
    value <= 0.04045 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4
  );
  return 0.2126 * linear[0] + 0.7152 * linear[1] + 0.0722 * linear[2];
}

function contrastRatio(foreground, background) {
  const values = [relativeLuminance(foreground), relativeLuminance(background)].sort((a, b) => b - a);
  return (values[0] + 0.05) / (values[1] + 0.05);
}

test("homepage category chips and arrows use WCAG AA contrast-safe brand colors", async () => {
  const styles = await readFile(new URL("../src/app/globals.css", import.meta.url), "utf8");
  const brandOrangeContrast = styles.match(/--brand-orange-contrast:\s*(#[0-9a-f]{6})/i)?.[1];

  assert.ok(brandOrangeContrast, "shared accessible orange token is defined");
  assert.match(styles, /html body \.category-rail \.category-rail-card\s*\{[^}]*background:\s*var\(--brand-orange-contrast\)\s*!important;[^}]*color:\s*#ffffff\s*!important;/i);
  assert.match(styles, /html body \.category-rail \.category-rail-card:hover\s*\{[^}]*background:\s*#a83b00\s*!important;[^}]*color:\s*#ffffff\s*!important;/i);
  assert.match(styles, /html body \.category-rail \.category-rail-card\.active\s*\{[^}]*background:\s*#963700\s*!important;[^}]*color:\s*#ffffff\s*!important;/i);
  assert.match(styles, /html body \.category-rail \.category-rail-arrow\s*\{[^}]*color:\s*var\(--brand-orange-contrast\)\s*!important;/i);
  assert.match(styles, /html body \.category-rail \.category-rail-card:focus-visible,[\s\S]*?outline:\s*3px solid #202a24\s*!important;/i);

  for (const background of [brandOrangeContrast, "#a83b00", "#963700"]) {
    assert.ok(contrastRatio("#ffffff", background) >= 4.5, `white text must reach 4.5:1 on ${background}`);
  }
  assert.ok(contrastRatio(brandOrangeContrast, "#ffffff") >= 4.5, "category arrows must reach 4.5:1 on white");
});

test("homepage supporting copy has readable contrast on the paper and white surfaces", async () => {
  const styles = await readFile(new URL("../src/app/globals.css", import.meta.url), "utf8");

  assert.match(styles, /html body \.hero-copy > p,[\s\S]*?html body \.hero-proof\s*\{[^}]*color:\s*#596057\s*!important;/i);
  assert.match(styles, /html body \.hero-note small\s*\{[^}]*color:\s*#555b52\s*!important;/i);
  assert.ok(contrastRatio("#596057", "#fbf8f2") >= 4.5);
  assert.ok(contrastRatio("#555b52", "#ffffff") >= 4.5);
});
