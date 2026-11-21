import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

const read = (path) => readFile(new URL(`../${path}`, import.meta.url), "utf8");

test("all Super Admin routes inherit the premium black theme", async () => {
  const layout = await read("src/app/super-admin/layout.tsx");
  const css = await read("src/app/globals.css");
  assert.match(layout, /super-admin-premium-theme/);
  assert.match(css, /--sa-premium-bg:\s*#080b0f/);
  assert.match(css, /--sa-premium-text:\s*#ffffff/);
  assert.match(css, /--sa-premium-orange:\s*#ff7417/);
  assert.match(css, /--sa-premium-green:\s*#22c878/);
  assert.match(css, /Secure entry, MFA and provisioning screens share the same dark surfaces/);
  assert.match(css, /prefers-reduced-motion:\s*reduce/);
});
