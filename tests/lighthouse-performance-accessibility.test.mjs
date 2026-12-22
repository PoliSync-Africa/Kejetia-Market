import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const sharpnessStyles = readFileSync("src/app/platform-visual-sharpness.css", "utf8");
const globalsStyles = readFileSync("src/app/globals.css", "utf8");

test("orange primary actions use the contrast-safe brand ink color", () => {
  assert.match(
    sharpnessStyles,
    /\.button-primary\s*\{[^}]*color:\s*var\(--brand-orange-contrast\)\s*!important/s,
    "primary actions on the brand-orange background must use the dark contrast color"
  );
});

test("festive balloon lighting avoids animating paint-heavy filter properties", () => {
  const lightingKeyframes = globalsStyles.match(/@keyframes\s+christmas-balloon-lights\s*\{([^}]*)\}/s);
  assert.ok(lightingKeyframes, "balloon lighting keyframes must remain present");
  assert.doesNotMatch(lightingKeyframes[1], /\bfilter\s*:/, "balloon lighting must not animate CSS filters");
});

test("festive word colour changes use discrete steps instead of continuous colour interpolation", () => {
  assert.match(
    globalsStyles,
    /\.christmas-wishes-banner\s+\.homepage-seo-heading\s+\.christmas-word\s*\{[^}]*animation-timing-function:\s*steps\(1,\s*end\)/s,
    "Christmas text should keep its changing colours while reducing per-frame repaints"
  );
});

test("Christmas greeting does not reserve paint-heavy text-shadow layers", () => {
  const greetingRule = globalsStyles.match(/\.christmas-wishes-banner \.homepage-seo-heading \.christmas-word\s*\{([^}]*)\}/s);
  assert.ok(greetingRule, "Christmas greeting colour animation styles must remain present");
  assert.match(greetingRule[1], /will-change:\s*color\s*;/);
  assert.doesNotMatch(greetingRule[1], /will-change:[^;}]*text-shadow/);
});

test("performance styles preserve reduced-motion support", () => {
  assert.match(globalsStyles, /@media\s*\(prefers-reduced-motion:\s*reduce\)/);
});
