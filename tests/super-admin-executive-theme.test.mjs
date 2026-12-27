import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

const css = await readFile(new URL("../src/app/globals.css", import.meta.url), "utf8");
const layout = await readFile(new URL("../src/app/super-admin/layout.tsx", import.meta.url), "utf8");

test("all Super Admin routes inherit the shared administration workspace wrapper", () => {
  assert.match(layout, /className="kj-admin-workspace"/);
});

test("Super Admin uses compact dashboard-scale typography and charcoal surfaces", () => {
  assert.match(css, /\.super-admin-premium-theme\s*\{[\s\S]*?background:\s*var\(--sa-canvas\)/);
  assert.match(css, /\.super-admin-premium-theme h1\s*\{\s*font-size:\s*22px !important/);
  assert.match(css, /\.super-admin-premium-theme h2\s*\{\s*font-size:\s*18px !important/);
  assert.match(css, /--sa-canvas:\s*#17191d/);
  assert.match(css, /--sa-surface:\s*#202329/);
  assert.match(css, /--sa-text:\s*#f8fafc/);
  assert.match(css, /--sa-accent:\s*#F36F21/);
  assert.match(css, /--sa-success:\s*#34d399/);
});

test("shared Super Admin styling preserves responsive sizing and compact tables/forms", () => {
  assert.match(css, /@media \(max-width: 760px\)\s*\{\s*\.super-admin-premium-theme/);
  assert.match(css, /\.super-admin-premium-theme :is\(input, select, textarea\)/);
  assert.match(css, /\.super-admin-premium-theme :is\(table\)/);
});
