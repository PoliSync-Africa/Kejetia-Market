import test from "node:test";
import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";

const middlewarePath = new URL("../src/middleware.ts", import.meta.url);
const rootMiddlewarePath = new URL("../middleware.ts", import.meta.url);

test("origin protection middleware is registered alongside the src app directory", () => {
  assert.equal(existsSync(middlewarePath), true, "src/middleware.ts must exist");
  assert.equal(
    existsSync(rootMiddlewarePath),
    false,
    "remove the duplicate root middleware so the configured src app structure is unambiguous",
  );
});

test("registered middleware fails closed when the origin verification header is missing or invalid", () => {
  const source = readFileSync(middlewarePath, "utf8");

  assert.match(source, /const ORIGIN_HEADER = ["']x-kejetia-origin-verify["']/);
  assert.match(source, /process\.env\.ORIGIN_VERIFY_SECRET/);
  assert.match(source, /status:\s*403/);
  assert.match(source, /status:\s*503/);
  assert.match(source, /matcher:\s*\[["']\/:path\*["']\]/);
  assert.match(source, /pathname === ["']\/api\/health["']/);
});


test("preview origin exception is restricted to the exact non-main Render service host", () => {
  const source = readFileSync(middlewarePath, "utf8");
  assert.match(source, /renderGitBranch !== "main"/);
  assert.match(source, /forwardedHost === request\.nextUrl\.host\.toLowerCase\(\)/);
  assert.match(source, /forwardedHost\.endsWith\("\.onrender\.com"\)/);
  assert.match(source, /PUBLIC_ORIGIN_HOSTS\.has\(forwardedHost\)/);
});
