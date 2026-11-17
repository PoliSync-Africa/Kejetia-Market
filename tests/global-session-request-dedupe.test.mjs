import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const read = (path) => readFileSync(new URL(path, import.meta.url), "utf8");
const host = read("../src/components/RouteAwareWorkspaceUi.tsx");
const workspace = read("../src/components/GlobalWorkspaceMenu.tsx");
const prompt = read("../src/components/VisitorSignInPrompt.tsx");
const homepage = read("../src/app/HomePageClient.tsx");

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

test("the public home page still uses its dedicated account UI and skips global session lookups", () => {
  assert.match(host, /if \(pathname === "\/"\) return/);
  assert.match(workspace, /if \(pathname === "\/"\) return null/);
});

test("floating sign-in is rendered only by the homepage for signed-out visitors", () => {
  assert.match(homepage, /import VisitorSignInPrompt from "@\/components\/VisitorSignInPrompt"/);
  assert.match(homepage, /<VisitorSignInPrompt sessionState=\{accountAuthLoading \? "checking" : isAuthenticated \? "signed-in" : "signed-out"\} \/>/);
  assert.doesNotMatch(host, /VisitorSignInPrompt/);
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
  assert.match(host, /setAccessMode\("super-admin"\)/);
  assert.match(host, /setAccessMode\("staff"\)/);
});
