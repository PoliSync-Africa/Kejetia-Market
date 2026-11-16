import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

const read = (path) => readFile(new URL(`../${path}`, import.meta.url), "utf8");

test("Sentry SDK dependency is declared and locked", async () => {
  const manifest = JSON.parse(await read("package.json"));
  const lockfile = JSON.parse(await read("package-lock.json"));

  assert.ok(manifest.dependencies["@sentry/nextjs"]);
  assert.equal(
    lockfile.packages[""].dependencies["@sentry/nextjs"],
    manifest.dependencies["@sentry/nextjs"],
  );
  assert.ok(lockfile.packages["node_modules/@sentry/nextjs"]);
});

test("Next.js instrumentation initializes Sentry in supported runtimes", async () => {
  const instrumentation = await read("src/instrumentation.ts");
  const browser = await read("src/instrumentation-client.ts");
  const server = await read("src/sentry.server.config.ts");
  const edge = await read("src/sentry.edge.config.ts");

  assert.match(instrumentation, /NEXT_RUNTIME === "nodejs"/);
  assert.match(instrumentation, /NEXT_RUNTIME === "edge"/);
  assert.match(browser, /NEXT_PUBLIC_SENTRY_DSN/);
  assert.match(browser, /export const onRouterTransitionStart = Sentry\.captureRouterTransitionStart/);
  for (const config of [browser, server, edge]) {
    assert.match(config, /sendDefaultPii:\s*false/);
    assert.match(config, /tracesSampleRate/);
  }
});

test("Sentry integration uses the supported config import and preserves existing Next.js config", async () => {
  const config = await read("next.config.ts");
  assert.match(config, /from ["']@sentry\/nextjs\/config["']/);
  assert.doesNotMatch(config, /from ["']@sentry\/nextjs["'];/);
  assert.match(config, /withSentryConfig\(nextConfig/);
  assert.match(config, /poweredByHeader:\s*false/);
  assert.match(config, /remotePatterns:/);
  assert.doesNotMatch(config, /tunnelRoute:/);
});
