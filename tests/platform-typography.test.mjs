import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";

const layout = readFileSync(new URL("../src/app/layout.tsx", import.meta.url), "utf8");
const typography = readFileSync(new URL("../src/app/platform-typography.css", import.meta.url), "utf8");

test("platform typography stylesheet loads after other global styles", () => {
  const typographyImport = layout.indexOf('import "./platform-typography.css";');
  const lastOtherStyleImport = Math.max(
    layout.indexOf('import "./globals.css";'),
    layout.indexOf('import "./footer-fixes.css";'),
    layout.indexOf('import "./ad-strip.css";'),
    layout.indexOf('import "./pro-storefront.css";')
  );
  assert.ok(typographyImport > lastOtherStyleImport);
});

test("platform typography defines readable consistent base and control sizes", () => {
  assert.match(typography, /--km-text-base:\s*1rem/);
  assert.match(typography, /--km-text-sm:\s*0\.875rem/);
  assert.match(typography, /font-family:\s*var\(--km-font-sans\)/);
  assert.match(typography, /@media\s*\(max-width:\s*760px\)/);
  assert.match(typography, /product-info h3/);
  assert.match(typography, /table/);
});
