import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const read = (path) => readFileSync(new URL(path, import.meta.url), "utf8");
const uploadRoute = read("../src/app/api/uploads/route.ts");
const productRoute = read("../src/app/api/seller/products/[id]/route.ts");

test("product and campaign image uploads have per-account hourly quotas", () => {
  assert.match(uploadRoute, /const PRODUCT_UPLOAD_LIMIT = 30/);
  assert.match(uploadRoute, /const CAMPAIGN_UPLOAD_LIMIT = 10/);
  assert.match(uploadRoute, /const key = `\$\{purpose\}:\$\{user\._id\.toString\(\)\}`/);
  assert.match(uploadRoute, /status: 429/);
  assert.match(uploadRoute, /Retry-After/);
});

test("upload route bounds the complete streamed multipart body", () => {
  assert.match(uploadRoute, /const maxRequestBodyBytes = MAX_IMAGE_UPLOAD_BYTES \+ 1024 \* 1024/);
  assert.match(uploadRoute, /totalBytes > maxRequestBodyBytes/);
  assert.match(uploadRoute, /await reader\.cancel\(\)/);
  assert.match(uploadRoute, /normalizeImageBuffer\(Buffer\.from\(await file\.arrayBuffer\(\)\), purpose\)/);
});

test("product image updates are restricted to the configured R2 public origin and path", () => {
  assert.match(productRoute, /function isAllowedProductImageUrl/);
  assert.match(productRoute, /imageUrl\.origin !== storageUrl\.origin/);
  assert.match(productRoute, /imageUrl\.protocol !== storageUrl\.protocol/);
  assert.match(productRoute, /const publicUrl = process\.env\.R2_PUBLIC_URL/);
  assert.match(productRoute, /approved Kejetia image storage URL/);
  assert.doesNotMatch(productRoute, /!\/^https\?:\\\/\\\//i\.test\(image\.trim\(\)\)/);
});
