import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const signupRoute = readFileSync(new URL("../src/app/api/auth/signup/route.ts", import.meta.url), "utf8");

test("phone-only signup omits email so sparse unique email indexes skip the document", () => {
  assert.match(signupRoute, /\.\.\.\(email \? \{ email \} : \{\}\)/);
  assert.doesNotMatch(signupRoute, /email:\s*email\s*\|\|\s*undefined/);
});

test("buyer signup omits an unverified phone so sparse unique phone indexes skip the document", () => {
  assert.match(signupRoute, /\.\.\.\(\(wantsSeller \|\| phoneVerificationRecord\) && phone \? \{ phone \} : \{\}\)/);
  assert.doesNotMatch(signupRoute, /phone:\s*phone\s*\|\|\s*undefined/);
});
