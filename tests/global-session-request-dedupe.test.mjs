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

test("floating sign-in is rendered only on the homepage for signed-out general visitors", () => {
  assert.match(host, /pathname === "\/" && accessMode === "general" && \(/);
  assert.match(host, /<VisitorSignInPrompt sessionState=\{sessionState\} \/>/);
  assert.match(host, /setSessionState\(standardResponse\.ok && standardData\?\.authenticated === true \? "signed-in" : "signed-out"\)/);
  assert.match(host, /setAccessMode\("super-admin"\)/);
  assert.match(host, /setAccessMode\("staff"\)/);
  assert.match(prompt, /if \(sessionState !== "signed-out" \|\| excludedRoute\) return null/);
});

test("auth and privileged routes remain excluded by the prompt component", () => {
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

test("the public home page uses its dedicated storefront workspace menu", () => {
  assert.match(workspace, /if \(pathname === "\/"\) return null/);
});
