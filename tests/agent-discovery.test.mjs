import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const read = (path) => readFileSync(new URL(path, import.meta.url), "utf8");

test("llms.txt starts with an H1 and advertises the canonical ARD manifest", () => {
  const route = read("../src/app/llms.txt/route.ts");
  assert.match(route, /^const content = `# Kejetia Market Online Shopping Mall/m);
  assert.match(route, /Content-Type": "text\/plain; charset=utf-8/);
  assert.match(route, /Access-Control-Allow-Origin": "\*"/);
  assert.match(route, /https:\/\/kejetiaonlinemall\.com\/\.well-known\/ard\.json/);
});

test("ARD manifest follows the ai-catalog envelope and entry requirements", () => {
  const route = read("../src/app/.well-known/ard.json/route.ts");
  assert.match(route, /specVersion: "1\.0"/);
  assert.match(route, /host: \{/);
  assert.match(route, /displayName: "Kejetia Market Online Shopping Mall"/);
  assert.match(route, /identifier: "urn:air:kejetiaonlinemall\.com:/);
  assert.match(route, /type: "text\/html"/);
  assert.match(route, /url: "https:\/\/kejetiaonlinemall\.com\//);
  assert.match(route, /representativeQueries: \[/);
  assert.match(route, /Content-Type": "application\/json; charset=utf-8/);
});

test("root layout advertises ARD and llms.txt using discovery links", () => {
  const layout = read("../src/app/layout.tsx");
  assert.match(layout, /rel="ard" href="\/\.well-known\/ard\.json"/);
  assert.match(layout, /rel="alternate" href="\/llms\.txt" type="text\/plain"/);
});
