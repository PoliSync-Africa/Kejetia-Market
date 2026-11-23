import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const read = (path) => readFileSync(new URL(path, import.meta.url), "utf8");
const homepage = read("../src/app/HomePageClient.tsx");
const prompt = read("../src/components/VisitorSignInPrompt.tsx");

test("homepage floating sign-in waits for verified Super Admin session status", () => {
  assert.match(homepage, /fetch\("\/api\/super-admin\/auth\/me"/);
  assert.match(homepage, /data\?\.authenticated === true/);
  assert.match(homepage, /setSuperAdminSessionState\("signed-in"\)/);
  assert.match(homepage, /setSuperAdminSessionState\("signed-out"\)/);
  assert.match(homepage, /setSuperAdminSessionState\("unknown"\)/);
  assert.match(homepage, /privilegedSessionState=\{superAdminSessionState\}/);
  assert.match(prompt, /privilegedSessionState !== "signed-out"/);
});

test("unknown or authenticated privileged sessions never display the guest prompt", () => {
  assert.match(prompt, /if \(sessionState !== "signed-out" \|\| privilegedSessionState !== "signed-out" \|\| excludedRoute\) return null/);
});
