import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const read = (path) => readFileSync(new URL(path, import.meta.url), "utf8");

const boundedObjectRoutes = [
  "../src/app/api/account/delivery-address/route.ts",
  "../src/app/api/account/lifecycle/route.ts",
  "../src/app/api/account/profile-photo/route.ts",
  "../src/app/api/admin/advertising/invite/route.ts",
  "../src/app/api/admin/advertising/route.ts",
  "../src/app/api/advertiser/activate/route.ts",
  "../src/app/api/advertiser/signup/route.ts",
  "../src/app/api/advertising/applications/route.ts",
  "../src/app/api/advertising/payments/initialize/route.ts",
  "../src/app/api/advertising/payments/verify/route.ts",
  "../src/app/api/orders/[id]/confirm-delivery/route.ts",
  "../src/app/api/orders/[id]/tracking/route.ts",
  "../src/app/api/orders/[id]/reviews/route.ts",
  "../src/app/api/orders/[id]/reconciliation/route.ts",
  "../src/app/api/seller/onboard/route.ts",
  "../src/app/api/seller/payout-account/route.ts",
  "../src/app/api/seller/products/route.ts",
  "../src/app/api/seller/products/[id]/route.ts",
  "../src/app/api/super-admin/reconciliation/decision/route.ts",
  "../src/app/api/super-admin/seller-applications/route.ts",
  "../src/app/api/search/assistant/route.ts",
  "../src/app/api/search/speak/route.ts"
];

test("small JSON write routes use a streaming byte-limited object parser", () => {
  for (const path of boundedObjectRoutes) {
    const source = read(path);
    assert.match(source, /readJsonObjectLimited\(request,/, path);
    assert.doesNotMatch(source, /request\.json\(\)/, path + " must not buffer raw JSON directly");
  }
});

test("JSON request byte ceilings fit endpoint payloads, including image metadata", () => {
  assert.match(read("../src/app/api/account/profile-photo/route.ts"), /readJsonObjectLimited\(request, 1_000_000\)/);
  assert.match(read("../src/app/api/seller/payout-account/route.ts"), /readJsonObjectLimited\(request, 4 \* 1024\)/);
  assert.match(read("../src/app/api/advertising/campaigns/route.ts"), /readJsonBodyLimited\(request, MAX_CAMPAIGN_REQUEST_BYTES\)/);
  assert.match(read("../src/app/api/advertising/campaigns/[id]/route.ts"), /readJsonBodyLimited\(request, MAX_CAMPAIGN_REQUEST_BYTES\)/);
});

test("shared JSON parser counts streamed bytes when Content-Length is unavailable or inaccurate", () => {
  const parser = read("../src/lib/limited-json.ts");
  assert.match(parser, /totalBytes \+= value\.byteLength/);
  assert.match(parser, /if \(totalBytes > maxBytes\)/);
  assert.match(parser, /await reader\.cancel\(\)/);
  assert.match(parser, /JSON\.parse\(new TextDecoder\(\)\.decode\(bytes\)\)/);
  assert.match(parser, /Array\.isArray\(parsed\.value\)/);
});
