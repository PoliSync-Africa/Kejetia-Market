import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const route = readFileSync(new URL("../src/app/api/auth/signup/route.ts", import.meta.url), "utf8");

test("signup multipart requests have a bounded total body size", () => {
  assert.match(route, /const MAX_SIGNUP_MULTIPART_BYTES = 128 \* 1024 \* 1024/);
  assert.match(route, /const MAX_SIGNUP_JSON_BYTES = 16 \* 1024/);
  assert.match(route, /readRequestWithLimit\(request: Request, maxBytes: number\)/);
  assert.match(route, /totalBytes \+= value\.byteLength/);
  assert.match(route, /totalBytes > maxBytes/);
  assert.match(route, /await reader\.cancel\(\)/);
  assert.match(route, /Registration request is too large\./);
  assert.match(route, /jsonError\("Registration request is too large\.", 413\)/);
});

test("signup bounds the request before multipart parsing and avoids per-chunk copies", () => {
  assert.match(route, /const boundedRequest = await readRequestWithLimit\(request, maxSignupBytes\)/);
  assert.match(route, /form = await boundedRequest\.formData\(\)/);
  assert.match(route, /Buffer\.concat\(chunks, totalBytes\)/);
  assert.doesNotMatch(route, /form = await request\.formData\(\)/);
  assert.doesNotMatch(route, /Buffer\.concat\(chunks\.map\(\(chunk\) => Buffer\.from\(chunk\)\)\)/);
});

test("signup keeps the existing per-file 15 MB upload limit", () => {
  assert.match(route, /file\.size > MAX_IMAGE_UPLOAD_BYTES/);
  assert.match(route, /MAX_IMAGE_UPLOAD_BYTES/);
});
