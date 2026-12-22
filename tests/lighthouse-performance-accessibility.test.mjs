import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const globalsStyles = readFileSync("src/app/globals.css", "utf8");

test("primary actions retain a high-contrast dark surface with white text", () => {
  assert.match(
    globalsStyles,
    /\.search-bar>button\[type=submit\],\.button-primary\s*\{[^}]*background:\s*var\(--brand-orange-contrast\);\s*color:\s*#fff/s,
    "primary actions using the dark brand surface must retain white text"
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

function relativeLuminance(hex) {
  const normalized = hex.length === 4 ? `#${[...hex.slice(1)].map(channel => channel + channel).join("")}` : hex;\n  const channels = normalized.slice(1).match(/.{2}/g).map(channel => parseInt(channel, 16) / 255);
  const linear = channels.map(value => value <= 0.04045 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4);
  return 0.2126 * linear[0] + 0.7152 * linear[1] + 0.0722 * linear[2];
}

test("animated Christmas greeting colours meet WCAG AA contrast on the green banner", () => {
  const keyframes = globalsStyles.match(/@keyframes\s+christmas-word-lights-premium\s*\{([\s\S]*?)\n\}/);
  assert.ok(keyframes, "the premium Christmas greeting animation must remain present");
  const colours = [...keyframes[1].matchAll(/color:\s*(#[0-9a-f]{3}(?:[0-9a-f]{3})?)/gi)].map(match => match[1]);
  assert.ok(colours.length >= 7, "all greeting colour stops must remain defined");
  const backgroundLuminance = relativeLuminance("#176b3b");
  for (const colour of colours) {
    const colourLuminance = relativeLuminance(colour);
    const ratio = (Math.max(colourLuminance, backgroundLuminance) + 0.05) /
      (Math.min(colourLuminance, backgroundLuminance) + 0.05);
    assert.ok(ratio >= 4.5, `${colour} has only ${ratio.toFixed(2)}:1 contrast on the green banner`);
  }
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
