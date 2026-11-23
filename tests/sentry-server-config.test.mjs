import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";

const config = readFileSync(new URL("../src/sentry.server.config.ts", import.meta.url), "utf8");

test("server Sentry config keeps automatic PII collection disabled", () => {
  assert.doesNotMatch(config, /sendDefaultPii\s*:/);
  assert.match(config, /delete event\.user/);
});

test("server Sentry error events remove request secrets and URL query strings", () => {
  assert.match(config, /delete event\.request\.cookies/);
  assert.match(config, /delete event\.request\.headers/);
  assert.match(config, /delete event\.request\.data/);
  assert.match(config, /delete event\.request\.query_string/);
  assert.match(config, /event\.request\.url\.split\("\?"\)\[0\]/);
});

test("server Sentry transactions scrub request contexts, extras, spans and linked-span attributes", () => {
  assert.match(config, /beforeSendTransaction\(event\)/);
  assert.match(config, /delete event\.extra/);
  assert.match(config, /delete contexts\.request/);
  assert.match(config, /delete contexts\.response/);
  assert.match(config, /beforeSendSpan:\s*Sentry\.withStaticSpan/);
  assert.match(config, /scrubSpanData\(link\.attributes\)/);
  for (const key of [
    '"url"',
    '"url.full"',
    '"url.query"',
    '"http.url"',
    '"http.target"',
    '"http.request.header.cookie"',
    '"http.request.header.authorization"',
    '"http.request.header.set-cookie"',
  ]) {
    assert.ok(config.includes(key), `sensitive span attribute ${key} must be scrubbed`);
  }
});
