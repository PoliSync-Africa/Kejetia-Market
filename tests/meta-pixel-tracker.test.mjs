import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

const source = async path => readFile(new URL(path, import.meta.url), "utf8");

test("Meta Pixel uses the configured ID and waits for advertising consent", async () => {
  const tracker = await source("../src/components/MetaPixelTracker.tsx");
  assert.match(tracker, /const PIXEL_ID = "1126045026692581"/);
  assert.match(tracker, /\?\.advertising === true/);
  assert.match(tracker, /if \(!advertisingConsent \|\| !ensurePixel\(\)\) return/);
  assert.match(tracker, /kejetia-cookie-preferences-updated/);
  assert.match(tracker, /consent", "revoke"/);
  assert.match(tracker, /consent", "grant"/);
});

test("Meta Pixel tracks useful public events without exposing private workspace page URLs", async () => {
  const tracker = await source("../src/components/MetaPixelTracker.tsx");
  assert.match(tracker, /"PageView"/);
  assert.match(tracker, /"ViewContent"/);
  assert.match(tracker, /"Search"/);
  assert.match(tracker, /"Contact"/);
  assert.match(tracker, /"CompleteRegistration"/);
  assert.match(tracker, /isAnalyticsPublicPath\(pathname\)/);
  assert.match(tracker, /seller\/registration-complete/);
  assert.match(tracker, /lastPageEvent/);
});

test("Meta Pixel tracker is mounted once from the shared root layout", async () => {
  const layout = await source("../src/app/layout.tsx");
  assert.match(layout, /import MetaPixelTracker from "@\/components\/MetaPixelTracker"/);
  assert.match(layout, /<MetaPixelTracker \/>/);
});
