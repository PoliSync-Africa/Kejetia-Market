import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

test("the approved orange is the only brand accent token loaded globally", async () => {
  const css = await readFile(new URL("../src/app/approved-brand-orange.css", import.meta.url), "utf8");
  const layout = await readFile(new URL("../src/app/layout.tsx", import.meta.url), "utf8");
  assert.match(css, /--brand-orange:\s*#F36F21/);
  assert.match(css, /--brand-orange-hover:\s*#F36F21/);
  assert.match(css, /--km-brand:\s*#F36F21/);
  assert.match(css, /--km-brand-hover:\s*#F36F21/);
  assert.match(css, /--km-premium-orange:\s*#F36F21/);
  assert.match(css, /--km-premium-orange-hover:\s*#F36F21/);
  assert.match(css, /\.button-primary[\s\S]*?background-color:\s*#F36F21/);
  assert.match(layout, /import "\.\/approved-brand-orange\.css";/);
  assert.match(css, /Semantic success\/error\/warning colors and product photography are preserved/);
});
