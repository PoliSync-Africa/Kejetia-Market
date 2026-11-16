import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const signupRoute = readFileSync(new URL("../src/app/api/auth/signup/route.ts", import.meta.url), "utf8");

test("signup requires email and omits a blank optional phone from the user document", () => {
  assert.match(signupRoute, /if \(!email\) return jsonError\("An email address is required to create an account\."\)/);
  assert.match(signupRoute, /\.\.\.\(phone \? \{ phone \} : \{\}\)/);
  assert.doesNotMatch(signupRoute, /phone:\s*phone\s*\|\|\s*undefined/);
});;

test("email-only signup omits phone so sparse unique phone indexes skip the document", () => {
  assert.match(signupRoute, /\.\.\.\(phone \? \{ phone \} : \{\}\)/);
  assert.doesNotMatch(signupRoute, /phone:\s*phone\s*\|\|\s*undefined/);
});
