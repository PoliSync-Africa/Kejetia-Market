import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const read = (path) => readFileSync(new URL(path, import.meta.url), "utf8");

test("Expo app is a separate native client and targets the existing marketplace API", () => {
  const pkg = JSON.parse(read("../mobile/package.json"));
  const app = JSON.parse(read("../mobile/app.json"));
  assert.equal(pkg.name, "kejetia-market-mobile");
  assert.match(pkg.dependencies.expo, /^~58\./);
  assert.equal(app.expo.ios.bundleIdentifier, "com.kejetiamarket.app");
  assert.equal(app.expo.android.package, "com.kejetiamarket.app");
  assert.equal(app.expo.extra.apiBaseUrl, "https://kejetiaonlinemall.com");
});

test("mobile foundation documents required server-side security boundaries", () => {
  const docs = read("../docs/EXPO_MOBILE_ARCHITECTURE.md");
  const readme = read("../mobile/README.md");
  assert.match(docs, /must never be embedded in a mobile binary/);
  assert.match(docs, /Keep Super Admin identity and session handling separate/);
  assert.match(docs, /Do not merge this branch to `main` without explicit approval/);
  assert.match(readme, /Never include MongoDB credentials, payment secret keys/);
});
