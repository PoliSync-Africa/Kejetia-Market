import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const home = readFileSync(new URL("../src/app/HomePageClient.tsx", import.meta.url), "utf8");

test("deal banner requests a higher-quality source image without a redundant Next Image quality prop", () => {
  assert.match(home, /photo-1523275335684-37898b6baf30\?auto=format&fit=crop&w=640&h=640&q=70/);
  assert.match(home, /alt="Minimal watch product" width=\{700\} height=\{700\} sizes="320px" loading="lazy" unoptimized/);
  assert.doesNotMatch(home, /photo-1523275335684-37898b6baf30[^"]*q=55/);
});
