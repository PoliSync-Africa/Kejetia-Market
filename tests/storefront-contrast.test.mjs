import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

function luminance(hex) {
  const channels = hex.replace("#", "").match(/.{2}/g).map((part) => parseInt(part, 16) / 255);
  const linear = channels.map((channel) =>
    channel <= 0.04045 ? channel / 12.92 : ((channel + 0.055) / 1.055) ** 2.4,
  );
  return 0.2126 * linear[0] + 0.7152 * linear[1] + 0.0722 * linear[2];
}

function contrastRatio(foreground, background) {
  const values = [luminance(foreground), luminance(background)].sort((a, b) => b - a);
  return (values[0] + 0.05) / (values[1] + 0.05);
}

function sharedPaletteColor(styles, token) {
  const match = styles.match(new RegExp(`--${token}:\\s*(#[0-9a-f]{6})\\s*;`, "i"));
  assert.ok(match, `Expected shared palette token --${token} to define a six-digit color`);
  return match[1];
}

test("storefront secondary copy and orange controls meet WCAG AA contrast", async () => {
  const styles = await readFile(new URL("../src/app/pro-storefront.css", import.meta.url), "utf8");
  const globals = await readFile(new URL("../src/app/globals.css", import.meta.url), "utf8");
  const orangeContrast = sharedPaletteColor(globals, "brand-orange-contrast");
  const orangeHover = sharedPaletteColor(globals, "brand-orange-hover");

  assert.match(styles, /\.hero-copy\\s*>\\s*p,[\\s\\S]*?\.search-bar\\s*\\{\\s*color:\\s*#555b53\\s*!important;/i);
  assert.match(styles, /\.search-bar input::placeholder\\s*\\{[^}]*color:\\s*#595959\\s*!important;[^}]*opacity:\\s*1\\s*!important;/i);
  assert.match(styles, /\.button-primary,[\\s\\S]*?\.catalogue-pagination \\.button\\s*\\{[^}]*background-color:\\s*var\\(--brand-orange-contrast\\)\\s*!important;[^}]*color:\\s*#ffffff\\s*!important;/i);

  for (const [foreground, background] of [
    ["#555b53", "#ffffff"],
    ["#555b53", "#fff5eb"],
    ["#595959", "#ffffff"],
    [orangeContrast, "#ffffff"],
    ["#ffffff", orangeContrast],
    ["#ffffff", orangeHover],
  ]) {
    assert.ok(
      contrastRatio(foreground, background) >= 4.5,
      `Expected ${foreground} on ${background} to meet WCAG AA, got ${contrastRatio(foreground, background).toFixed(2)}:1`,
    );
  }
});
