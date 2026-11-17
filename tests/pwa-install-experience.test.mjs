import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";

const read = (path) => readFileSync(new URL(path, import.meta.url), "utf8");

test("PWA install prompt is registered in the shared app shell", () => {
  const layout = read("../src/app/layout.tsx");
  const prompt = read("../src/components/PwaInstallPrompt.tsx");
  assert.match(layout, /import PwaInstallPrompt from "@\/components\/PwaInstallPrompt"/);
  assert.match(layout, /<PwaInstallPrompt \/>/);
  assert.match(prompt, /beforeinstallprompt/);
  assert.match(prompt, /appinstalled/);
});

test("PWA install prompt is limited to the public homepage and hidden when installed", () => {
  const prompt = read("../src/components/PwaInstallPrompt.tsx");
  assert.match(prompt, /pathname !== "\/"/);
  assert.match(prompt, /isStandalone/);
  assert.match(prompt, /display-mode: standalone/);
  assert.match(prompt, /navigator\.standalone/);
});

test("iOS install guidance explains the Safari Add to Home Screen flow", () => {
  const prompt = read("../src/components/PwaInstallPrompt.tsx");
  assert.match(prompt, /How to install/);
  assert.match(prompt, /Add to Home Screen/);
  assert.match(prompt, /open this page directly in Safari/);
});

test("service worker does not cache APIs or authenticated navigation responses", () => {
  const worker = read("../public/sw.js");
  assert.match(worker, /url\.pathname\.startsWith\("\/api\/"\)/);
  assert.match(worker, /Never intercept APIs, navigations, non-GET requests, or cross-origin traffic/);
  assert.match(worker, /!\/private\|no-store\/i\.test\(cacheControl\)/);
  assert.match(worker, /!response\.headers\.has\("Set-Cookie"\)/);
});
