import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

const source = async path => readFile(new URL(path, import.meta.url), "utf8");

test("Meta Pixel uses the configured ID and waits for advertising consent", async () => {
  const tracker = await source("../src/components/MetaPixelTracker.tsx");
  assert.match(tracker, /const PIXEL_ID = "1126045026692581"/);
  assert.match(tracker, /\?\.advertising === true/);
  assert.match(tracker, /if \(typeof window === "undefined" \|\| !hasAdvertisingConsent\(\)\)/);
  assert.match(tracker, /setPixelReady\(status === "loaded"\)/);
  assert.match(tracker, /kejetia-cookie-preferences-updated/);
  assert.match(tracker, /consent", "revoke"/);
  assert.match(tracker, /consent", "grant"/);
});

test("Meta Pixel tracks useful public events without exposing private workspace page URLs", async () => {
  const tracker = await source("../src/components/MetaPixelTracker.tsx");
  assert.match(tracker, /"PageView"/);
  assert.match(tracker, /"ViewContent"/);
  assert.match(tracker, /"Search"/);
  assert.match(tracker, /"Contact"/);
  assert.match(tracker, /"CompleteRegistration"/);
  assert.match(tracker, /isAnalyticsPublicPath\(pathname\)/);
  assert.match(tracker, /registration-complete/);
  assert.match(tracker, /lastPageEvent/);
  assert.match(tracker, /if \(window\.location\.search \|\| window\.location\.hash\) return/);
  assert.match(tracker, /window\.location\.search/);
  assert.match(tracker, /window\.location\.hash/);
  assert.doesNotMatch(tracker, /\("set", "page", pathname\)/);
});

test("Meta Pixel tracker is mounted once from the shared root layout", async () => {
  const layout = await source("../src/app/layout.tsx");
  assert.match(layout, /import MetaPixelTracker from "@\/components\/MetaPixelTracker"/);
  assert.match(layout, /<MetaPixelTracker \/>/);
});

test("Meta Pixel reports load failures, supports retry, and disables automatic history tracking", async () => {
  const tracker = await source("../src/components/MetaPixelTracker.tsx");
  const dashboard = await source("../src/components/SuperAdminAnalyticsCentre.tsx");
  const policy = await source("../src/lib/analytics-path-policy.ts");
  assert.match(tracker, /script\.onload/);
  assert.match(tracker, /script\.onerror/);
  assert.match(tracker, /reportPixelStatus\(consentStillAllowed \? "failed" : "revoked"\)/);
  assert.match(tracker, /kejetia-meta-pixel-retry/);
  assert.match(tracker, /disablePushState = true/);
  assert.match(tracker, /window\.location\.search/);
  assert.match(tracker, /window\.location\.hash/);
  assert.doesNotMatch(tracker, /\("set", "page", pathname\)/);
  assert.match(tracker, /PRIVATE_ROUTE_PREFIXES|isAnalyticsPublicPath\(pathname\)/);
  assert.match(tracker, /isAnalyticsPublicPath\(pathname\)/);
  assert.match(policy, /"\/verify-email"/);
  assert.match(dashboard, /Meta Pixel tracking/);
  assert.match(dashboard, /Not loaded — this browser has not granted advertising-cookie consent/);
  assert.match(dashboard, /Open public storefront to retry/);
});


test("Super Admin dashboard includes consent-aware Meta Pixel diagnostics without loading tracking from the card", async () => {
  const dashboard = await source("../src/app/super-admin/page.tsx");
  const statusCard = await source("../src/components/MetaPixelStatusCard.tsx");
  assert.ok(dashboard.includes('import MetaPixelStatusCard from "@/components/MetaPixelStatusCard";'));
  assert.match(dashboard, /<MetaPixelStatusCard \/>/);
  assert.match(statusCard, /kejetia-meta-pixel-status/);
  assert.doesNotMatch(statusCard, /kejetia-meta-pixel-retry/);
  assert.match(statusCard, /Open public storefront/);
  assert.match(statusCard, /href="https:\/\/kejetiaonlinemall\.com\/" target="_blank" rel="noopener noreferrer"/);
  assert.match(statusCard, /Enable advertising consent/);
  assert.match(statusCard, /advertising consent/);
  assert.match(statusCard, /Private admin page views and workspace URLs are excluded from Meta PageView tracking/);
});


test("Meta Pixel follows queue contract, retries failures, and never initializes on private routes", async () => {
  const tracker = await source("../src/components/MetaPixelTracker.tsx");
  assert.match(tracker, /pixel\.push = pixel/);
  assert.match(tracker, /function isPixelEligiblePath\(pathname: string\)/);
  assert.match(tracker, /if \(isPixelEligiblePath\(pathname\)\)/);
  assert.match(tracker, /const onOnline = \(\) =>/);
  assert.match(tracker, /window\.addEventListener\("online", onOnline\)/);
  assert.match(tracker, /window\.__kejetiaMetaPixelStatus !== "failed"/);
  assert.match(tracker, /existingScript\?\.dataset\.status === "loading"/);
  assert.match(tracker, /window\.fbq\?\.loaded/);
  assert.match(tracker, /pixel\.queue = pixel\.queue\.filter/);
  assert.match(tracker, /args\[1\] === "revoke"/);
});

test("Meta Pixel does not overwrite consent withdrawal when the script finishes loading late", async () => {
  const tracker = await source("../src/components/MetaPixelTracker.tsx");
  const onloadStart = tracker.indexOf("script.onload");
  const onerrorStart = tracker.indexOf("script.onerror", onloadStart);
  assert.ok(onloadStart >= 0 && onerrorStart > onloadStart, "script handlers should exist in order");
  const onloadHandler = tracker.slice(onloadStart, onerrorStart);
  assert.match(onloadHandler, /if \(!hasAdvertisingConsent\(\)\)/);
  assert.match(onloadHandler, /pixel\("consent", "revoke"\)/);
  assert.match(onloadHandler, /pixel\("consent", "grant"\)/);
  assert.match(onloadHandler, /reportPixelStatus\("revoked"\)/);
  assert.match(onloadHandler, /script\.dataset\.status = "revoked"[\s\S]*?pixel\.loaded = true/);
  assert.match(onloadHandler, /reportPixelStatus\("loaded"\)/);
});

test("Meta Pixel failure after consent withdrawal keeps the revoked status", async () => {
  const tracker = await source("../src/components/MetaPixelTracker.tsx");
  const onerrorStart = tracker.indexOf("script.onerror");
  assert.ok(onerrorStart >= 0, "script error handler should exist");
  const onerrorHandler = tracker.slice(onerrorStart, tracker.indexOf("reportPixelStatus(consentStillAllowed", onerrorStart) + 90);
  assert.match(onerrorHandler, /const consentStillAllowed = hasAdvertisingConsent\(\)/);
  assert.match(onerrorHandler, /script\.dataset\.status = consentStillAllowed \? "failed" : "revoked"/);
  assert.match(onerrorHandler, /reportPixelStatus\(consentStillAllowed \? "failed" : "revoked"\)/);
});

test("Meta Pixel status card preserves revoked status when advertising consent is off", async () => {
  const statusCard = await source("../src/components/MetaPixelStatusCard.tsx");
  const readStart = statusCard.indexOf("function readPixelStatus()");
  const readEnd = statusCard.indexOf("\n}\n\nconst statusCopy", readStart);
  assert.ok(readStart >= 0 && readEnd > readStart, "readPixelStatus should exist");
  const readPixelStatus = statusCard.slice(readStart, readEnd);
  assert.match(readPixelStatus, /const current = .*__kejetiaMetaPixelStatus/);
  assert.match(readPixelStatus, /if \(!advertisingConsent\) return current === "revoked" \? "revoked" : "consent-required"/);
  assert.match(readPixelStatus, /if \(current\) return current/);
});

test("Meta Pixel ignores stale load and error callbacks after the active request changes", async () => {
  const tracker = await source("../src/components/MetaPixelTracker.tsx");
  const requestGuard = tracker.indexOf("const isCurrentRequest = () =>");
  const onloadStart = tracker.indexOf("script.onload = () =>", requestGuard);
  const onerrorStart = tracker.indexOf("script.onerror = () =>", onloadStart);
  assert.ok(requestGuard >= 0 && onloadStart > requestGuard && onerrorStart > onloadStart);
  const guard = tracker.slice(requestGuard, onloadStart);
  assert.match(guard, /document\.getElementById\(SCRIPT_ID\) === script/);
  assert.match(guard, /window\.fbq === pixel/);
  assert.match(guard, /window\._fbq === pixel/);
  const onloadHandler = tracker.slice(onloadStart, onerrorStart);
  assert.match(onloadHandler, /if \(!isCurrentRequest\(\)\) return/);
  assert.match(onloadHandler, /if \(!hasAdvertisingConsent\(\)\)/);
  assert.match(onloadHandler, /reportPixelStatus\("revoked"\)/);
  const onerrorHandler = tracker.slice(onerrorStart, tracker.indexOf("reportPixelStatus(consentStillAllowed", onerrorStart));
  assert.match(onerrorHandler, /if \(!isCurrentRequest\(\)\) return/);
});
