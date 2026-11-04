import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const route = readFileSync(new URL("../src/app/api/seller/business-documents/route.ts", import.meta.url), "utf8");

test("seller business-document uploads are streamed with a hard multipart body cap", () => {
  assert.match(route, /const MAX_MULTIPART_BODY_BYTES = MAX_IMAGE_UPLOAD_BYTES \+ 1024 \* 1024/);
  assert.match(route, /async function readBoundedRequestBody\(request: Request, maxBytes: number\)/);
  assert.match(route, /totalBytes > maxBytes/);
  assert.match(route, /await reader\.cancel\(\)/);
  assert.match(route, /readBoundedRequestBody\(request, MAX_MULTIPART_BODY_BYTES\)/);
  assert.match(route, /new Request\(request\.url, \{ method: "POST", headers, body: rawBody(?: as unknown as BodyInit)? \}\)/);
  assert.match(route, /error\.message === "body_too_large"/);
  assert.match(route, /status: 413/);
  assert.doesNotMatch(route, /form = await request\.formData\(\)/);
});
