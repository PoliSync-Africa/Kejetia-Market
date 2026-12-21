import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

test("homepage brand loads the official horizontal logo directly without the Next.js optimizer", async () => {
  const homePage = await readFile(new URL("../src/app/HomePageClient.tsx", import.meta.url), "utf8");
  const imageStart = homePage.indexOf('className="kejetia-official-logo"');
  const imageEnd = homePage.indexOf("/>", imageStart);
  assert.notEqual(imageStart, -1);
  assert.notEqual(imageEnd, -1);
  const image = homePage.slice(imageStart, imageEnd);
  assert.match(image, /src="\/kejetia-market-logo-1140\.webp"/);
  assert.match(image, /alt="KEJETIA MARKET ONLINE SHOPPING MALL"/);
  assert.match(image, /unoptimized/);
  assert.match(image, /width=\{1140\}/);
  assert.match(image, /height=\{380\}/);

  // The legacy JPG was removed; verify the approved retained source used by the generator.
  await readFile(new URL("../public/kejetia-market-horizontal-source.JPG", import.meta.url));
  await readFile(new URL("../public/kejetia-onlinemall-logo.PNG", import.meta.url));
  const generator = await readFile(new URL("../scripts/prepare-brand-assets.mjs", import.meta.url), "utf8");
  assert.ok(generator.includes('"../public/kejetia-market-horizontal-source.JPG"'));
  assert.ok(generator.includes('"../public/kejetia-onlinemall-logo.PNG"'));

  const sharedHeader = await readFile(new URL("../src/components/KejetiaBrandHeader.tsx", import.meta.url), "utf8");
  const profileLayout = await readFile(new URL("../src/app/profile/[id]/layout.tsx", import.meta.url), "utf8");
  const footerLogo = await readFile(new URL("../public/kejetia-footer-logo.svg", import.meta.url), "utf8");
  assert.ok(sharedHeader.includes('src="/kejetia-market-logo-1140.webp"'));
  assert.ok(profileLayout.includes('`${siteUrl}/og-image.png`'));
  assert.ok(footerLogo.includes('href="/kejetia-market-logo-760.webp"'));
});

test("brand WebP is generated from retained source artwork during dev and production builds", async () => {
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

test("responsive horizontal logo variants are generated and size-checked", async () => {
  const homePage = await readFile(new URL("../src/app/HomePageClient.tsx", import.meta.url), "utf8");
  const generator = await readFile(new URL("../scripts/prepare-brand-assets.mjs", import.meta.url), "utf8");
  const assertion = await readFile(new URL("../scripts/assert-brand-assets.mjs", import.meta.url), "utf8");
  assert.match(generator, /\[240, 380, 480, 760, 1140\]\.map\(\(width\)/);
  assert.ok(generator.includes("kejetia-market-logo-${width}.webp"));
  assert.ok(generator.includes(".resize({ width: variant.width, withoutEnlargement: true, kernel: sharp.kernel.lanczos3 })"));
  assert.ok(generator.includes(".webp({ quality: 100, effort: 6, smartSubsample: false })"));
  // Scope the no-<picture> assertion to the header logo only; other homepage
  // components may legitimately use picture/source for responsive product media.
  const logoStart = homePage.indexOf('className="brand brand-logo-link brand-lockup-motion"');
  const logoEnd = homePage.indexOf("</Link>", logoStart);
  assert.notEqual(logoStart, -1);
  assert.notEqual(logoEnd, -1);
  const logoLockup = homePage.slice(logoStart, logoEnd);
  assert.ok(!logoLockup.includes("<picture>"));
  assert.ok(!logoLockup.includes('type="image/webp"'));
  assert.ok(logoLockup.includes('src="/kejetia-market-logo-1140.webp"'));
  assert.ok(assertion.includes("kejetia-market-logo-${width}.webp"));
});

test("horizontal logo generation prefers the canonical source in clean checkouts", async () => {
  const generator = await readFile(new URL("../scripts/prepare-brand-assets.mjs", import.meta.url), "utf8");
  const canonicalLogo = await readFile(new URL("../public/kejetia-onlinemall-logo.PNG", import.meta.url));
  assert.ok(canonicalLogo.byteLength > 0, "canonical logo source must exist in the repository");

  const canonicalSource = generator.indexOf('"../public/kejetia-onlinemall-logo.PNG"');
  const legacySource = generator.indexOf('"../public/kejetia-market-horizontal-source.JPG"');
  assert.notEqual(canonicalSource, -1, "generator must include canonical logo source");
  assert.notEqual(legacySource, -1, "generator must preserve legacy fallback");
  assert.ok(canonicalSource < legacySource, "canonical source must be preferred over legacy fallback");
  assert.match(generator, /Expected public\/kejetia-onlinemall-logo\.PNG/);
});
