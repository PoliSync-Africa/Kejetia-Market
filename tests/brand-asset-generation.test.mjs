import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

test("homepage brand uses the committed logo asset to avoid broken image requests", async () => {
  const homePage = await readFile(new URL("../src/app/HomePageClient.tsx", import.meta.url), "utf8");
  const imageStart = homePage.indexOf('className="kejetia-brand-frame kejetia-brand-icon"');
  const imageEnd = homePage.indexOf("/>", imageStart);
  assert.notEqual(imageStart, -1);
  assert.notEqual(imageEnd, -1);
  const image = homePage.slice(imageStart, imageEnd);
  assert.match(image, /src="\/kejetia-logo-square-112\.webp"/);
  assert.match(image, /unoptimized/);
  assert.match(image, /width=\{56\}/);
  assert.match(image, /height=\{56\}/);
});

test("brand WebP is generated from the original PNG during dev and production builds", async () => {
  const pkg = JSON.parse(await readFile(new URL("../package.json", import.meta.url), "utf8"));
  const generator = await readFile(new URL("../scripts/prepare-brand-assets.mjs", import.meta.url), "utf8");
  assert.match(pkg.scripts.predev, /prepare-brand-assets\.mjs/);
  assert.match(pkg.scripts.prebuild, /prepare-brand-assets\.mjs/);
  assert.match(pkg.scripts.build, /assert-brand-assets\.mjs/);
  const assertion = await readFile(new URL("../scripts/assert-brand-assets.mjs", import.meta.url), "utf8");
  assert.match(assertion, /kejetia-logo-square-112\.webp/);
  assert.match(generator, /kejetia-logo-square-512\.png/);
  assert.match(generator, /kejetia-logo-square-112\.webp/);
  assert.match(generator, /\.resize\(112, 112/);
  assert.match(generator, /\.webp\(\{ quality: 82/);
});
