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

test("homepage announcement and secondary copy use readable desktop and mobile sizes", async () => {
  const styles = await readFile(new URL("../src/app/platform-typography.css", import.meta.url), "utf8");

  assert.match(styles, /html body \.market-announcement-slide\s*\{[^}]*font-size:\s*12px\s*!important;[^}]*line-height:\s*1\.35\s*!important;/i);
  assert.match(styles, /html body \.hero-proof\s*\{[^}]*font-size:\s*12px\s*!important;/i);
  assert.match(styles, /html body \.benefit-row small,[\s\S]*?html body \.trust-inner small\s*\{[^}]*font-size:\s*12px\s*!important;[^}]*line-height:\s*1\.5\s*!important;/i);
  assert.match(styles, /html body \.section-head p\s*\{[^}]*font-size:\s*14px\s*!important;[^}]*line-height:\s*1\.55\s*!important;/i);
  const mobileStyles = styles.slice(styles.lastIndexOf("@media (max-width: 760px)"));
  assert.match(mobileStyles, /html body \.market-announcement-slide\s*\{[^}]*font-size:\s*12px\s*!important;/i);
  assert.match(styles, /html body \.header-action,[\s\S]*?html body \.mobile-bottom-nav > button\s*\{[^}]*font-size:\s*11px\s*!important;/i);
  assert.match(styles, /html body \.button\s*\{[^}]*min-height:\s*44px\s*!important;/i);
});

test("secondary homepage text colors maintain WCAG AA contrast on light surfaces", async () => {
  const styles = await readFile(new URL("../src/app/platform-typography.css", import.meta.url), "utf8");

  assert.match(styles, /html body \.benefit-row small,[\s\S]*?color:\s*#555b52\s*!important;/i);
  assert.match(styles, /html body \.section-head p\s*\{[^}]*color:\s*#5d665d\s*!important;/i);
  assert.ok(contrastRatio("#555b52", "#ffffff") >= 4.5);
  assert.ok(contrastRatio("#5d665d", "#ffffff") >= 4.5);
});
