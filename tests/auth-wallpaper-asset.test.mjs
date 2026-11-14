import test from "node:test";
import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";

const wallpaperPath = new URL("../public/auth-wallpaper.png", import.meta.url);
const stylesheetPaths = [
  "../src/app/globals.css",
  "../src/app/pro-storefront.css",
  "../src/app/seller-registration-responsive.css",
];

test("authentication pages use the canonical wallpaper asset", () => {
  assert.equal(existsSync(wallpaperPath), true, "Expected renamed wallpaper asset to exist");

  const stylesheets = stylesheetPaths.map((path) => ({
    path,
    content: readFileSync(new URL(path, import.meta.url), "utf8"),
  }));

  for (const stylesheet of stylesheets) {
    assert.match(stylesheet.content, /\/auth-wallpaper\.png/, `Missing canonical wallpaper reference in ${stylesheet.path}`);
    assert.doesNotMatch(
      stylesheet.content,
      /Sign_in%3Aup_Background_wallpaper\.PNG|Sign_in:up_Background_wallpaper\.PNG/i,
      `Legacy wallpaper filename remains in ${stylesheet.path}`,
    );
  }
});
