import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const config = readFileSync(new URL("../next.config.ts", import.meta.url), "utf8");
const packageJson = JSON.parse(
  readFileSync(new URL("../package.json", import.meta.url), "utf8")
);

test("production build uses Next.js production compilation", () => {
  assert.match(packageJson.scripts.build, /next build/);
  assert.doesNotMatch(config, /swcMinify\s*:\s*false/);
  assert.doesNotMatch(config, /compress\s*:\s*false/);
});

test("Lucide icon imports are optimized for smaller client bundles", () => {
  assert.match(config, /optimizePackageImports\s*:\s*\[\s*"lucide-react"\s*\]/);
});
