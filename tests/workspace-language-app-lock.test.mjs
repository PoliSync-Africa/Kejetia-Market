import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const read = path => readFileSync(new URL(path, import.meta.url), "utf8");

test("workspace menu exposes persistent language, password, recovery, and app-lock settings", () => {
  const menu = read("../src/components/GlobalWorkspaceMenu.tsx");
  assert.match(menu, /kejetia-language/);
  assert.match(menu, /Asante Twi/);
  assert.match(menu, /Français/);
  assert.match(menu, /\/settings\/security/);
  assert.match(menu, /\/settings\/mfa/);
  assert.match(menu, /\/settings\/app-lock/);
  assert.match(menu, /\/forgot-password/);
  assert.match(menu, /Password &amp; sign-in security/);
  assert.match(menu, /Device authenticator &amp; app lock/);
});

test("workspace menu panel is anchored to the left on desktop and remains viewport-safe on mobile", () => {
  const styles = read("../src/app/workspace-menu-security.css");
  assert.match(styles, /\.global-workspace-panel\{left:28px!important;right:auto!important/);
  assert.match(styles, /@media\(max-width:760px\)\{\.global-workspace-panel\{left:14px!important\}\}/);
  assert.match(styles, /@media\(max-width:360px\)\{\.global-workspace-panel\{left:10px!important\}\}/);
  assert.match(styles, /max-height:calc\(100dvh - 24px\)/);
});

test("app lock uses PBKDF2 for passcodes and warns it is a device-local convenience lock", () => {
  const settings = read("../src/app/settings/app-lock/page.tsx");
  const guard = read("../src/components/AppLockGuard.tsx");
  assert.match(settings, /PBKDF2/);
  assert.match(guard, /PBKDF2/);
  assert.match(settings, /not account authentication/i);
  assert.match(settings, /clearing browser data/i);
  assert.match(guard, /userVerification: "required"/);
});
