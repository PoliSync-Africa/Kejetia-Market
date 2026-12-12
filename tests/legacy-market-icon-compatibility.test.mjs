import assert from "node:assert/strict";
import { test } from "node:test";
import { GET } from "../src/app/kejetia-market-icon.svg/route.ts";

test("legacy market icon URL permanently redirects to the official square logo", () => {
  const response = GET();

  assert.equal(response.status, 308);
  assert.equal(response.headers.get("location"), "/kejetia-logo-square-512.png");
  assert.equal(response.headers.get("cache-control"), "public, max-age=86400");
});
