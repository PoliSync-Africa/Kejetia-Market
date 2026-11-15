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

test("registered middleware keeps missing or invalid origin verification fail-closed for protected requests", () => {
  const source = readFileSync(middlewarePath, "utf8");

  assert.match(source, /const ORIGIN_HEADER = ["']x-kejetia-origin-verify["']/);
  assert.match(source, /process\.env\.ORIGIN_VERIFY_SECRET/);
  assert.match(source, /status:\s*403/);
  assert.match(source, /status:\s*503/);
  assert.match(source, /matcher:\s*\[["']\/:path\*["']\]/);
  assert.match(source, /pathname === ["']\/api\/health["']/);
});


test("direct Render page navigation redirects to the canonical domain without bypassing API protection", () => {
  const source = readFileSync(middlewarePath, "utf8");

  assert.match(source, /request\.nextUrl\.hostname === "kejetia-market\.onrender\.com"/);
  assert.match(source, /\["GET", "HEAD"\]\.includes\(request\.method\.toUpperCase\(\)\)/);
  assert.match(source, /!pathname\.startsWith\("\/api\/"\)/);
  assert.match(source, /!pathname\.startsWith\("\/_next\/"\)/);
  assert.match(source, /!request\.headers\.has\(ORIGIN_HEADER\)/);
  assert.match(source, /!request\.headers\.has\("x-forwarded-host"\)/);
  assert.match(source, /"https:\/\/kejetiaonlinemall\.com"/);
  assert.match(source, /NextResponse\.redirect\(canonicalUrl, 308\)/);
});
