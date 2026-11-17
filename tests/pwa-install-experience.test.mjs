import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const read = (path) => readFileSync(new URL(path, import.meta.url), "utf8");

test("PWA install prompt is registered in the shared app shell", () => {
  const layout = read("../src/app/layout.tsx");
  const prompt = read("../src/components/PwaInstallPrompt.tsx");
  assert.match(layout, /import PwaInstallPrompt from "@\\/components\\/PwaInstallPrompt"/);
  assert.match(layout, /<PwaInstallPrompt \/>/);
  assert.match(prompt, /beforeinstallprompt/);
  assert.match(prompt, /appinstalled/);
});

test("PWA install prompt is limited to the public homepage and hidden when installed", () => {
  const prompt = read("../src/components/PwaInstallPrompt.tsx");
  assert.match(prompt, /pathname !== "\/"/);
  assert.match(prompt, /isStandalone/);
  assert.match(prompt, /display-mode: standalone/);
  assert.match(prompt, /standalone\\?: boolean/);
  assert.match(prompt, /\\}\\)\\.standalone/);
});

test("iPhone installation instructions are prominent and visible immediately", () => {
  const prompt = read("../src/components/PwaInstallPrompt.tsx");
  assert.match(prompt, /Install Kejetia Market/);
  assert.match(prompt, /On iPhone:/);
  assert.match(prompt, /Add to Home Screen/);
  assert.match(prompt, /open the site directly in Safari/);
  assert.match(prompt, /border: "2px solid #ff6500"/);
  assert.match(prompt, /How to Add/);
  assert.match(prompt, /aria-expanded=\\{showIosSteps\\}/);
  assert.match(prompt, /aria-controls="kejetia-ios-install-steps"/);
  assert.match(prompt, /\\{isIos && showIosSteps && \\(/);
  assert.match(prompt, /<div id="kejetia-ios-install-steps">/);
  assert.match(prompt, /\\{showIosSteps \\? "Hide steps" : "How to Add"\\}/);
  assert.match(prompt, /setShowIosSteps\\(\\(visible\\) => !visible\\)/);
});

test("iPhone installation instructions include a usable Add shortcut", () => {
  const prompt = read("../src/components/PwaInstallPrompt.tsx");
  assert.match(prompt, /On iPhone:/);
  assert.match(prompt, /Add to Home Screen/);
  assert.match(prompt, /tap <strong>Add<\\/strong>/);
  assert.match(prompt, /aria-controls="kejetia-ios-install-steps"/);
});

test("install prompt dismissal persists across page reloads with storage-failure fallback", () => {
  const prompt = read("../src/components/PwaInstallPrompt.tsx");
  assert.match(prompt, /DISMISSAL_KEY = "kejetia:pwa-install-prompt:dismissed:v1"/);
  assert.match(prompt, /window\\.localStorage\\.getItem\\(DISMISSAL_KEY\\)/);
  assert.match(prompt, /window\\.localStorage\\.setItem\\(DISMISSAL_KEY, "true"\\)/);
  assert.match(prompt, /function dismiss\\(\\)/);
  assert.match(prompt, /catch \\{/);
});

test("install prompt reports native install errors without crashing or silently dismissing", () => {
  const prompt = read("../src/components/PwaInstallPrompt.tsx");
  assert.match(prompt, /await installEvent\\.prompt\\(\\)/);
  assert.match(prompt, /installEvent && <button type="button" onClick=\\{install\\}/);
  assert.match(prompt, />Add<\\/button>/);
  assert.match(prompt, /const choice = await installEvent\\.userChoice/);
  assert.match(prompt, /setInstallError\\(true\\)/);
  assert.match(prompt, /\\(!installEvent && !isIos && !installError\\)/);
  assert.match(prompt, /role="status"/);
});

test("service worker does not cache APIs or authenticated navigation responses", () => {
  const worker = read("../public/sw.js");
  assert.match(worker, /url\\.pathname\\.startsWith\\("\/api\/"\\)/);
  assert.match(worker, /Never intercept APIs, navigations, non-GET requests, or cross-origin traffic/);
  assert.match(worker, /!\\/private\\|no-store\\/i\\.test\\(cacheControl\\)/);
  assert.match(worker, /!response\\.headers\\.has\\("Set-Cookie"\\)/);
});
