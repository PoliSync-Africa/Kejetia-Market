import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const read = (path) => readFileSync(new URL(path, import.meta.url), "utf8");
const host = read("../src/components/RouteAwareWorkspaceUi.tsx");
const workspace = read("../src/components/GlobalWorkspaceMenu.tsx");
const prompt = read("../src/components/VisitorSignInPrompt.tsx");

test("global workspace and sign-in controls share one standard-session request per refresh", () => {
  assert.equal(host.split('fetch("/api/auth/me"').length - 1, 1);
  assert.equal(host.split('fetch("/api/super-admin/auth/me"').length - 1, 1);
  assert.doesNotMatch(workspace, /fetch\(["']\/api\/auth\/me/);
  assert.doesNotMatch(prompt, /fetch\(["']\/api\/auth\/me/);
  assert.match(host, /Promise\.all\(/);
});

test("shared session refresh deduplicates focus and visibility events", () => {
  assert.match(host, /if \(activeRequest\) return/);
  assert.match(host, /now - lastRefreshAt < 500/);
  assert.match(host, /window\.addEventListener\("focus", refreshSharedSession\)/);
  assert.match(host, /window\.addEventListener\("pageshow", refreshSharedSession\)/);
  assert.match(host, /document\.addEventListener\("visibilitychange", onVisibilityChange\)/);
});

test("homepage resolves guest session but does not render the global workspace menu", () => {
  assert.match(host, /pathname === "\/" && accessMode === "general" && \(/);
  assert.match(host, /pathname !== "\/" && \(/);
  assert.match(workspace, /if \(pathname === "\/"\) return null/);
});

test("floating sign-in appears only on the guest homepage and is hidden on auth or privileged routes", () => {
  assert.match(host, /pathname === "\/" && accessMode === "general" && \(/);
  assert.match(host, /setAccessMode\("super-admin"\)/);
  assert.match(host, /setAccessMode\("staff"\)/);
  for (const route of [
    'pathname === "/account"',
    'pathname === "/signup"',
    'pathname === "/signin"',
    'pathname === "/sign-in"',
    'pathname === "/login"',
    'pathname === "/admin"',
    'pathname.startsWith("/super-admin")',
  ]) {
    assert.ok(prompt.includes(route), `missing floating prompt exclusion: ${route}`);
  }
});
