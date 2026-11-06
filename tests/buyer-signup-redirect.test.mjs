import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const accountPage = readFileSync(new URL("../src/app/account/page.tsx", import.meta.url), "utf8");

test("buyer signup redirects to marketplace while seller onboarding remains intact", () => {
  const sellerRedirect = accountPage.indexOf('if (mode === "signup" && signupAccountType === "seller")');
  const buyerRedirect = accountPage.indexOf('if (mode === "signup")', sellerRedirect);
  const advertiserSigninRedirect = accountPage.indexOf('if (mode === "signin" && data.user?.advertiserAccount)', buyerRedirect);
  const finalMessage = accountPage.indexOf("setMessage((current) => current || data.message", advertiserSigninRedirect);

  assert.ok(sellerRedirect >= 0);
  assert.ok(buyerRedirect > sellerRedirect, "seller onboarding must be checked before the generic signup redirect");
  assert.ok(advertiserSigninRedirect > buyerRedirect);
  assert.ok(finalMessage > advertiserSigninRedirect);
  assert.ok(accountPage.slice(buyerRedirect, advertiserSigninRedirect).includes('window.location.assign("/")'));
  assert.ok(accountPage.slice(sellerRedirect, buyerRedirect).includes('window.location.assign("/seller")'));
});
