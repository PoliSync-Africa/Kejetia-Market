import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

const read = (path) => readFile(new URL(`../${path}`, import.meta.url), "utf8");
const AUTH_SCOPE = "main.app-page:is(.account-auth-wallpaper, .kj-auth-screen):not(#kj-auth-a):not(#kj-auth-b)";
const ADMIN_SCOPE = ".kj-admin-workspace:not(#kj-admin-a):not(#kj-admin-b)";

function rule(css, selector) {
  const start = css.indexOf(`${selector} {`);
  assert.notEqual(start, -1, `missing rule: ${selector}`);
  return css.slice(start, css.indexOf("}", start));
}

test("authentication screens have a clean neutral canvas with no wallpaper", async () => {
  const css = await read("src/app/auth-admin-redesign.css");
  const canvas = rule(css, AUTH_SCOPE);
  assert.match(canvas, /background: #F5F6F7 !important/);
  assert.match(canvas, /background-image: none !important/);
  assert.doesNotMatch(css, /url\(/, "the redesign layer must not load any wallpaper, photo or illustration");
  assert.doesNotMatch(css, /background(-image)?:[^;]*gradient\(/, "the redesign layer paints no gradients");
});

test("every rendered account-access screen opts into the authentication layer", async () => {
  for (const page of ["forgot-password", "reset-password", "verify-email", "super-admin/login", "super-admin/step-up", "super-admin/mfa/setup", "super-admin/setup", "signup", "advertiser/signup"]) {
    assert.match(await read(`src/app/${page}/page.tsx`), /kj-auth-screen|account-auth-wallpaper/, page);
  }
  const onboarding = await read("src/app/seller/onboarding/page.tsx");
  assert.match(onboarding, /fetch\("\/api\/seller\/onboard"/);
  assert.match(onboarding, /fetch\("\/api\/seller\/activate"/);
  assert.match(onboarding, /Post without a shop/);
  assert.match(await read("src/app/sell/page.tsx"), /api\/auth\/me/);
  assert.match(await read("src/app/account/page.tsx"), /app-page kj-auth-screen/);
});
test("the Sign In / Sign Up toggle links to the existing flows and marks the active side", async () => {
  const toggle = await read("src/components/AuthModeToggle.tsx");
  assert.match(toggle, /<Link\s+href=\{signInHref\}/);
  assert.match(toggle, /<Link\s+href=\{signUpHref\}/);
  assert.match(toggle, /aria-current=\{active === "signin" \? "page" : undefined\}/);
  assert.match(toggle, /aria-current=\{active === "signup" \? "page" : undefined\}/);
  assert.match(toggle, /if \(busy \|\| isActive\) event\.preventDefault\(\)/, "presses are ignored while a submission is in flight");
  assert.doesNotMatch(toggle, /fetch\(|useState|localStorage/, "the toggle only navigates; it holds no auth state");

  const account = await read("src/app/account/page.tsx");
  assert.match(account, /<AuthModeToggle active=\{mode\} signInHref="\/account" signUpHref=\{signupContinuation \|\| "\/signup"\} busy=\{busy\} \/>/);
  const signup = await read("src/app/signup/page.tsx");
  assert.match(signup, /<AuthModeToggle active="signup" signInHref=\{signInHref\} signUpHref="\/signup" busy=\{busy \|\| otpBusy\} \/>/);

  const css = await read("src/app/auth-admin-redesign.css");
  const active = rule(css, `${AUTH_SCOPE} .auth-mode-toggle-option.is-active`);
  assert.match(active, /background: #F36F21 !important/);
  assert.match(rule(css, `${AUTH_SCOPE} .auth-mode-toggle-option`), /min-height: 44px !important/);
  assert.match(css, /\.auth-mode-toggle-option:focus-visible \{ outline: 2px solid #202124 !important/);
});

test("the redesign leaves authentication requests and validation untouched", async () => {
  const account = await read("src/app/account/page.tsx");
  assert.match(account, /fetch\("\/api\/auth\/signout"/);
  assert.match(account, /data\.ok !== true/, "signed-out state still depends on the server's confirmation");
  const signup = await read("src/app/signup/page.tsx");
  assert.match(signup, /fetch\("\/api\/auth\/signup"/);
  assert.match(signup, /pattern="\[\+\]233\[0-9\]\{9\}"/, "Ghana mobile format is preserved");
  assert.match(signup, /Verify your email address before creating your account\./);
  assert.match(await read("src/app/forgot-password/page.tsx"), /fetch\("\/api\/auth\/forgot-password"/);
  assert.match(await read("src/app/reset-password/page.tsx"), /fetch\("\/api\/auth\/reset-password"/);
  assert.match(await read("src/app/verify-email/page.tsx"), /fetch\("\/api\/auth\/verify-email"/);
  const adminLogin = await read("src/app/super-admin/login/page.tsx");
  assert.match(adminLogin, /fetch\("\/api\/super-admin\/auth\/signin"/);
  assert.match(adminLogin, /data\.mfaRequired/);
});

test("the administration wrappers are presentation only and keep server access checks", async () => {
  const adminLayout = await read("src/app/admin/layout.tsx");
  const superAdminLayout = await read("src/app/super-admin/layout.tsx");
  for (const layout of [adminLayout, superAdminLayout]) {
    assert.match(layout, /className="kj-admin-workspace"/);
    assert.doesNotMatch(layout, /fetch\(|cookies\(|redirect\(/);
  }
  const dashboard = await read("src/app/super-admin/page.tsx");
  assert.match(dashboard, /if \(!superAdmin\) redirect\("\/super-admin\/login"\)/);
  assert.match(dashboard, /<SuperAdminOverviewMetrics \/>/, "dashboard metrics still come from the existing live component");
  assert.equal((dashboard.match(/className="super-admin-nav-link/g) || []).length, 11, "no navigation entry added or removed");
});

test("the administration workspace uses the Kejetia palette on a light canvas", async () => {
  const css = await read("src/app/auth-admin-redesign.css");
  assert.match(rule(css, ADMIN_SCOPE), /background: #F5F6F7 !important/);
  assert.match(rule(css, `${ADMIN_SCOPE} .super-admin-sidebar`), /background: #202124 !important/);
  assert.match(rule(css, `${ADMIN_SCOPE} .super-admin-nav-link.active`), /border-left-color: #F36F21 !important/);
  assert.match(rule(css, `${ADMIN_SCOPE} .button-primary`), /background: #F36F21 !important/);
  assert.match(rule(css, `${ADMIN_SCOPE} .admin-dashboard-live`), /color: #168447 !important/);
  assert.match(rule(css, `${ADMIN_SCOPE} .admin-table-wrap`), /overflow-x: auto !important/, "wide tables scroll instead of dropping columns");
  assert.match(css, /prefers-reduced-motion: reduce/);
});
