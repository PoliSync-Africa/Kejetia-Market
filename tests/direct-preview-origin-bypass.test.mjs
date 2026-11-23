import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import {
  getDirectPreviewHostname,
  isDirectPreviewRequest,
} from "../src/lib/origin-staging-host.mjs";

const middleware = readFileSync(new URL("../src/middleware.ts", import.meta.url), "utf8");

test("only the current Render PR preview hostname qualifies for a direct-origin exception", () => {
  assert.equal(
    getDirectPreviewHostname("kejetia-market-pr-398.onrender.com"),
    "kejetia-market-pr-398.onrender.com",
  );
  assert.equal(getDirectPreviewHostname("kejetia-market.onrender.com"), null);
  assert.equal(getDirectPreviewHostname("kejetiaonlinemall.com"), null);
  assert.equal(getDirectPreviewHostname("www.kejetiaonlinemall.com"), null);
  assert.equal(getDirectPreviewHostname("another-service-pr-398.onrender.com"), null);
  assert.equal(getDirectPreviewHostname("kejetia-market-pr-398.onrender.com.evil.test"), null);
  assert.equal(getDirectPreviewHostname("kejetia-market-pr-398.onrender.com:443"), null);
  assert.equal(getDirectPreviewHostname(undefined), null);
  assert.equal(getDirectPreviewHostname(""), null);
});

test("a real preview service may match its own exact hostname, with or without a port", () => {
  const renderExternalHostname = "kejetia-market-pr-398.onrender.com";
  assert.equal(isDirectPreviewRequest({
    requestHost: renderExternalHostname,
    nextUrlHostname: renderExternalHostname,
    renderExternalHostname,
  }), true);
  assert.equal(isDirectPreviewRequest({
    requestHost: renderExternalHostname + ":443",
    nextUrlHostname: "internal-upstream.onrender.com",
    renderExternalHostname,
  }), true);
});

test("spoofing a preview Host header cannot enable bypass on the production Render service", () => {
  assert.equal(isDirectPreviewRequest({
    requestHost: "kejetia-market-pr-398.onrender.com",
    nextUrlHostname: "kejetia-market.onrender.com",
    renderExternalHostname: "kejetia-market.onrender.com",
  }), false);

  assert.equal(isDirectPreviewRequest({
    requestHost: "kejetia-market-pr-398.onrender.com",
    nextUrlHostname: "kejetia-market-pr-398.onrender.com",
    renderExternalHostname: "kejetia-market.onrender.com",
  }), false);
});

test("preview requests for another PR and malformed host values do not qualify", () => {
  const renderExternalHostname = "kejetia-market-pr-398.onrender.com";
  assert.equal(isDirectPreviewRequest({
    requestHost: "kejetia-market-pr-397.onrender.com",
    nextUrlHostname: "kejetia-market-pr-397.onrender.com",
    renderExternalHostname,
  }), false);
  assert.equal(isDirectPreviewRequest({
    requestHost: "kejetia-market-pr-398.onrender.com.evil.test",
    nextUrlHostname: "kejetia-market-pr-398.onrender.com.evil.test",
    renderExternalHostname,
  }), false);
  assert.equal(isDirectPreviewRequest({
    requestHost: null,
    nextUrlHostname: null,
    renderExternalHostname,
  }), false);
  assert.equal(isDirectPreviewRequest({
    requestHost: "kejetia-market-pr-398.onrender.com",
    nextUrlHostname: "kejetia-market-pr-398.onrender.com",
    renderExternalHostname: undefined,
  }), false);
});

test("middleware derives preview exemption and forwarded-origin allowlist from Render service identity", () => {
  assert.match(middleware, /getDirectPreviewHostname\(process\.env\.RENDER_EXTERNAL_HOSTNAME\)/);
  assert.match(middleware, /isDirectPreviewRequest\(\{/);
  assert.match(middleware, /renderExternalHostname: process\.env\.RENDER_EXTERNAL_HOSTNAME/);
  assert.doesNotMatch(middleware, /kejetia-market-pr-\d+\.onrender\.com/);
});
