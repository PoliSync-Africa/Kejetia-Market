import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const resetPasswordRoute = readFileSync(
  new URL("../src/app/api/auth/reset-password/route.ts", import.meta.url),
  "utf8",
);

test("password recovery accepts standard email addresses and six-digit numeric codes", () => {
  assert.ok(resetPasswordRoute.includes(String.raw`/^[^\s@]+@[^\s@]+\.[^\s@]+$/`));
  assert.ok(resetPasswordRoute.includes(String.raw`/^\d{6}$/`));
  assert.ok(!resetPasswordRoute.includes(String.raw`/^[^\\s@]+@[^\\s@]+\\.[^\\s@]+$/`));
  assert.ok(!resetPasswordRoute.includes(String.raw`/^\\d{6}$/`));
});
