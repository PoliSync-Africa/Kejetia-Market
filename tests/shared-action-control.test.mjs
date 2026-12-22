import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

const read = (path) => readFile(new URL(`../${path}`, import.meta.url), "utf8");

test("shared ActionControl exposes explicit async lifecycle and prevents duplicate invocation", async () => {
  const component = await read("src/components/ActionControl.tsx");

  assert.match(component, /export type ActionControlState\s*=\s*"idle"\s*\|\s*"running"\s*\|\s*"success"\s*\|\s*"error"/);
  assert.match(component, /onAction\s*:\s*\(\)\s*=>\s*Promise<void>\s*\|\s*void/);
  assert.match(component, /useRef/);
  assert.match(component, /inFlightRef\.current/);
  assert.match(component, /aria-live="polite"/);
  assert.match(component, /aria-busy=/);
  assert.match(component, /role="status"/);
  assert.match(component, /role="alert"/);
  assert.match(component, /onClick=\{handleClick\}/);
  assert.match(component, /catch(?:\s*\([^)]*\))?\s*\{[\s\S]*?setState\("error"\);[\s\S]*?setAnnouncement\(errorMessage\);/);
  assert.doesNotMatch(component, /setAnnouncement\(error instanceof Error/);
});

test("shared action-control motion respects reduced-motion preferences", async () => {
  const styles = await read("src/app/platform-design-system.css");
  assert.match(styles, /\.km-action-control/);
  assert.match(styles, /\.km-action-control__spinner/);
  assert.match(styles, /@media\s*\(prefers-reduced-motion:\s*reduce\)/);
  assert.match(styles, /animation:\s*none\s*!important/);
});

test("historical orders refresh uses shared async feedback and awaits the real request", async () => {
  const page = await read("src/app/admin/orders/page.tsx");

  assert.match(page, /import ActionControl from ["']@\/components\/ActionControl["']/);
  assert.match(page, /const loadOrders = useCallback\(async \(\) =>/);
  assert.match(page, /await fetch\(["']\/api\/admin\/orders/);
  assert.match(page, /<ActionControl[\s\S]*?onAction=\{loadOrders\}[\s\S]*?runningLabel=["']Refreshing…["']/);
  assert.doesNotMatch(page, /setRefreshKey/);
});
