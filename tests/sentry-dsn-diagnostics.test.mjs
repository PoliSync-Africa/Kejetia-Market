import test from "node:test";
import assert from "node:assert/strict";
import { resolveSentryDsn } from "../src/lib/sentry-dsn.ts";

test("missing Sentry DSN emits an actionable production diagnostic", () => {
  const previousNodeEnv = process.env.NODE_ENV;
  const previousError = console.error;
  const messages = [];
  process.env.NODE_ENV = "production";
  console.error = (...args) => messages.push(args.join(" "));

  try {
    assert.equal(resolveSentryDsn("", "  "), undefined);
    assert.equal(messages.length, 1);
    assert.match(messages[0], /Event reporting is disabled/);
    assert.match(messages[0], /NEXT_PUBLIC_SENTRY_DSN/);
  } finally {
    console.error = previousError;
    if (previousNodeEnv === undefined) delete process.env.NODE_ENV;
    else process.env.NODE_ENV = previousNodeEnv;
  }
});

test("Sentry DSN resolution trims values and prefers the server-only override", () => {
  assert.equal(
    resolveSentryDsn(" https://public.example/1 ", " https://server.example/2 "),
    "https://server.example/2",
  );
  assert.equal(resolveSentryDsn(" https://public.example/1 "), "https://public.example/1");
});
