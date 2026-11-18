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

test("workspace dropdown is anchored directly to the hamburger at every viewport width", () => {
  const menu = read("../src/components/GlobalWorkspaceMenu.tsx");
  const styles = read("../src/app/workspace-menu-security.css");
  const globalStyles = read("../src/app/globals.css");
  assert.match(menu, /className="global-workspace-menu-anchor"/);
  assert.match(menu, /global-workspace-menu-anchor[\s\S]*global-workspace-panel/);
  assert.match(styles, /\.global-workspace-menu-anchor\{position:relative/);
  assert.match(styles, /\.global-workspace-panel\{left:0!important;right:auto!important;top:calc\(100% \+ 8px\)!important/);
  assert.match(styles, /max-height:calc\(100dvh - 24px\)/);
  assert.match(globalStyles, /\.global-workspace-menu-anchor > \.global-workspace-panel\s*\{[\s\S]*?position: absolute !important;[\s\S]*?top: calc\(100% \+ 8px\) !important;[\s\S]*?left: 0 !important;/);
  assert.match(globalStyles, /@media \(max-width: 760px\)\s*\{\s*\.global-workspace-menu-anchor > \.global-workspace-panel/);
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


test("account language settings page loads and saves only supported account preferences", () => {
  const page = read("../src/app/settings/language/page.tsx");
  const auth = read("../src/lib/auth.ts");
  const accountSettings = read("../src/app/api/account/settings/route.ts");
  assert.match(page, /\/api\/auth\/me/);
  assert.match(page, /\/api\/account\/settings/);
  assert.match(page, /disabled=\{loading \|\| saving \|\| !authenticated\}/);
  assert.match(auth, /settings\?: \{ language\?: "en" \| "tw" \| "fr" \}/);
  assert.match(auth, /\["en", "tw", "fr"\]\.includes\(user\.settings\?\.language\)/);
  assert.match(accountSettings, /key === "language" \? \["en", "tw", "fr"\]/);
  assert.match(read("../src/components/GlobalWorkspaceMenu.tsx"), /href="\/settings\/language"/);
  assert.doesNotMatch(read("../src/components/GlobalWorkspaceMenu.tsx"), /fetch\(["\']\/api\/auth\/me/);
  assert.match(read("../src/components/RouteAwareWorkspaceUi.tsx"), /initialLanguage=\{language\}/);
  assert.match(read("../src/components/RouteAwareWorkspaceUi.tsx"), /account\.settings\?\.language/);
  assert.match(read("../src/components/GlobalWorkspaceMenu.tsx"), /kejetia:language-change/);
});
