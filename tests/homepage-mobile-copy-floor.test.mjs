import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

test("homepage mobile supporting copy avoids undersized text", async () => {
  const styles = await readFile(new URL("../src/app/platform-typography.css", import.meta.url), "utf8");
  const mobileStart = styles.lastIndexOf("@media (max-width: 760px)");
  assert.ok(mobileStart >= 0, "homepage mobile typography rules are defined");
  const mobileStyles = styles.slice(mobileStart);

  assert.match(mobileStyles, /html body \.hero-note b\s*\{[^}]*font-size:\s*12px\s*!important;/i);
  assert.match(mobileStyles, /html body \.hero-note small\s*\{[^}]*font-size:\s*12px\s*!important;[^}]*line-height:\s*1\.5\s*!important;/i);
  assert.match(mobileStyles, /html body \.benefit-row small,[\s\S]*?html body \.trust-inner small\s*\{[^}]*font-size:\s*12px\s*!important;/i);
  assert.match(mobileStyles, /html body \.section-head p\s*\{[^}]*font-size:\s*13px\s*!important;/i);
  assert.match(mobileStyles, /html body \.eyebrow,[\s\S]*?html body \.section-kicker\s*\{[^}]*font-size:\s*12px\s*!important;/i);
  assert.match(mobileStyles, /html body \.footer-column > a,[\s\S]*?html body \.footer-brand > p\s*\{[^}]*font-size:\s*12px\s*!important;/i);
  assert.match(mobileStyles, /html body \.footer-bottom\s*\{[^}]*font-size:\s*12px\s*!important;/i);
});

test("compact navigation and announcement copy retain their mobile-safe sizing", async () => {
  const styles = await readFile(new URL("../src/app/platform-typography.css", import.meta.url), "utf8");
  const mobileStart = styles.lastIndexOf("@media (max-width: 760px)");
  const mobileStyles = styles.slice(mobileStart);
  assert.match(mobileStyles, /html body \.market-announcement-slide\s*\{[^}]*font-size:\s*12px\s*!important;/i);
  assert.match(styles, /html body \.header-action,[\s\S]*?html body \.mobile-bottom-nav > button\s*\{[^}]*font-size:\s*11px\s*!important;/i);
});
