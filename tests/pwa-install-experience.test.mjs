import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const read = (path) => readFileSync(new URL(path, import.meta.url), "utf8");

test("PWA install prompt is registered in the shared app shell", () => {
  const layout = read("../src/app/layout.tsx");
  const prompt = read("../src/components/PwaInstallPrompt.tsx");
  assert.ok(layout.includes('import PwaInstallPrompt from "@/components/PwaInstallPrompt"'));
  assert.ok(layout.includes("<PwaInstallPrompt />"));
  assert.ok(prompt.includes("beforeinstallprompt"));
  assert.ok(prompt.includes("appinstalled"));
});

test("PWA install prompt is limited to the public homepage and hidden when installed", () => {
  const prompt = read("../src/components/PwaInstallPrompt.tsx");
  assert.ok(prompt.includes('pathname !== "/"'));
  assert.ok(prompt.includes("isStandalone"));
  assert.ok(prompt.includes("display-mode: standalone"));
  assert.ok(prompt.includes("standalone?: boolean"));
  assert.ok(prompt.includes(").standalone"));
});

test("iPhone installation instructions are prominent and visible immediately", () => {
  const prompt = read("../src/components/PwaInstallPrompt.tsx");
  assert.ok(prompt.includes("Install Kejetia Market"));
  assert.ok(prompt.includes("On iPhone:"));
  assert.ok(prompt.includes("Add to Home Screen"));
  assert.ok(prompt.includes("open the site directly in Safari"));
  assert.ok(prompt.includes('border: "2px solid #ff6500"'));
  assert.ok(prompt.includes("How to Add"));
  assert.ok(prompt.includes("aria-expanded={showIosSteps}"));
  assert.ok(prompt.includes('aria-controls="kejetia-ios-install-steps"'));
  assert.ok(prompt.includes("{isIos && showIosSteps && ("));
  assert.ok(prompt.includes('<div id="kejetia-ios-install-steps">'));
  assert.ok(prompt.includes('{showIosSteps ? "Hide steps" : "How to Add"}'));
  assert.ok(prompt.includes("setShowIosSteps((visible) => !visible)"));
});

test("iPhone installation instructions include a usable Add shortcut", () => {
  const prompt = read("../src/components/PwaInstallPrompt.tsx");
  assert.ok(prompt.includes("On iPhone:"));
  assert.ok(prompt.includes("Add to Home Screen"));
  assert.ok(prompt.includes("tap <strong>Add</strong>"));
  assert.ok(prompt.includes('aria-controls="kejetia-ios-install-steps"'));
});

test("install prompt dismissal persists across page reloads with storage-failure fallback", () => {
  const prompt = read("../src/components/PwaInstallPrompt.tsx");
  assert.ok(prompt.includes('DISMISSAL_KEY = "kejetia:pwa-install-prompt:dismissed:v1"'));
  assert.ok(prompt.includes("window.localStorage.getItem(DISMISSAL_KEY)"));
  assert.ok(prompt.includes('window.localStorage.setItem(DISMISSAL_KEY, "true")'));
  assert.ok(prompt.includes("function dismiss()"));
  assert.ok(prompt.includes("catch {"));
});

test("install prompt reports native install errors without crashing or silently dismissing", () => {
  const prompt = read("../src/components/PwaInstallPrompt.tsx");
  assert.ok(prompt.includes("await installEvent.prompt()"));
  assert.ok(prompt.includes("installEvent && <button type=\"button\" onClick={install}"));
  assert.ok(prompt.includes(">Add</button>"));
  assert.ok(prompt.includes("const choice = await installEvent.userChoice"));
  assert.ok(prompt.includes("setInstallError(true)"));
  assert.ok(prompt.includes("(!installEvent && !isIos && !installError)"));
  assert.ok(prompt.includes('role="status"'));
});

test("service worker does not cache APIs or authenticated navigation responses", () => {
  const worker = read("../public/sw.js");
  assert.ok(worker.includes('url.pathname.startsWith("/api/")'));
  assert.ok(worker.includes("Never intercept APIs, navigations, non-GET requests, or cross-origin traffic"));
  assert.ok(worker.includes("!/private|no-store/i.test(cacheControl)"));
  assert.ok(worker.includes('!response.headers.has("Set-Cookie")'));
});
