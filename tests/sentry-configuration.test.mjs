import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

const read = (path) => readFile(new URL(`../${path}`, import.meta.url), "utf8");

test("Sentry SDK dependency is declared and locked", async () => {
  const manifest = JSON.parse(await read("package.json"));
  const lockfile = JSON.parse(await read("package-lock.json"));

  assert.ok(manifest.dependencies["@sentry/nextjs"]);
  assert.equal(lockfile.packages[""].dependencies["@sentry/nextjs"], manifest.dependencies["@sentry/nextjs"]);
  assert.ok(lockfile.packages["node_modules/@sentry/nextjs"]);
});

test("Next.js instrumentation initializes Sentry with supported, privacy-safe options", async () => {
  const instrumentation = await read("src/instrumentation.ts");
  const browser = await read("src/instrumentation-client.ts");
  const server = await read("src/sentry.server.config.ts");
  const edge = await read("src/sentry.edge.config.ts");

  assert.ok(instrumentation.includes('NEXT_RUNTIME === "nodejs"'));
  assert.ok(instrumentation.includes('NEXT_RUNTIME === "edge"'));
  assert.ok(browser.includes("NEXT_PUBLIC_SENTRY_DSN"));
  assert.ok(browser.includes("export const onRouterTransitionStart = Sentry.captureRouterTransitionStart"));
  for (const config of [browser, server, edge]) {
    assert.ok(!config.includes("sendDefaultPii"));
    // Sentry SDK v11's installed option types do not support sendDefaultPii.
    // The privacy contract is instead enforced by scrubbing event, transaction,
    // span, and request fields below; do not require the unsupported option.
    assert.ok(config.includes("beforeSend(event)"));
    assert.ok(config.includes("delete event.user"));
    assert.ok(config.includes("delete event.request.headers"));
    assert.ok(config.includes("delete event.request.query_string"));
    assert.ok(config.includes("beforeSendTransaction(event)"));
    assert.ok(config.includes('traceLifecycle: "static"'));
    assert.ok(config.includes("delete event.extra"));
    assert.ok(config.includes("contexts.trace ="));
    assert.ok(config.includes("scrubSpanData(traceContext.data)"));
    assert.ok(config.includes("beforeSendSpan: Sentry.withStaticSpan((span) => {"));
    assert.ok(config.includes("http.request.header.authorization"));
    assert.ok(config.includes("tracesSampleRate"));
    // The installed Sentry SDK rejects sendDefaultPii as a supported option.
    // Ensure these initializers do not enable or configure automatic PII collection.
    assert.doesNotMatch(config, /sendDefaultPii\s*:/);
    assert.match(config, /tracesSampleRate/);
    // Error capture is explicitly 100%; tracesSampleRate is only performance sampling.
    assert.match(config, /sampleRate:\s*1\.0/);
    assert.doesNotMatch(config, /ignoreErrors\s*:/);
    assert.match(config, /beforeSend\(event\)[\s\S]*?return event;/);
  }

  // Diagnostics must be opt-in and must not be enabled by default.
  assert.match(browser, /debug:\s*process\.env\.NEXT_PUBLIC_SENTRY_DEBUG === "true"/);
  assert.match(server, /debug:\s*process\.env\.SENTRY_DEBUG === "true"/);
  assert.match(edge, /debug:\s*process\.env\.SENTRY_DEBUG === "true"/);
});

test("Sentry integration uses the supported config import and preserves existing Next.js config", async () => {
  const config = await read("next.config.ts");
  assert.ok(config.includes("@sentry/nextjs/config"));
  assert.ok(!config.includes('from "@sentry/nextjs";'));
  assert.ok(config.includes("withSentryConfig(nextConfig"));
  assert.ok(config.includes("poweredByHeader: false"));
  assert.ok(config.includes("remotePatterns:"));
  assert.ok(!config.includes("tunnelRoute:"));
});

test("global error boundary reports rendering failures to Sentry and supports recovery", async () => {
  const globalError = await read("src/app/global-error.tsx");
  assert.ok(globalError.includes('"use client"'));
  assert.ok(globalError.includes("Sentry.captureException(error)"));
  assert.ok(globalError.includes("onClick={() => reset()}"));
  assert.ok(globalError.includes('<html lang="en">'));
  assert.ok(globalError.includes("<body>"));
});

test("product detail uses Next.js Image without requiring a remote image allowlist for seller URLs", async () => {
  const productPage = await read("src/app/product/[slug]/page.tsx");
  assert.ok(productPage.includes("next/image"));
  assert.ok(productPage.includes("<Image"));
  assert.ok(productPage.includes("unoptimized"));
  assert.ok(!productPage.includes("<img "));
});
