import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const read = (path) => readFileSync(new URL(path, import.meta.url), "utf8");
const template = read("../.github/PULL_REQUEST_TEMPLATE.md");
const processDoc = read("../docs/RELEASE_PROCESS.md");
const workflow = read("../.github/workflows/ci.yml");

test("PR template requires preview evidence and the complete CI safety suite", () => {
  assert.match(template, /Render PR preview was opened/);
  assert.match(template, /desktop and mobile layouts/i);
  assert.match(template, /Payment changes use provider test mode or isolated mocks only/);
  assert.match(template, /No merge until checks pass and a reviewer approves/);
  assert.match(template, /Preview URL/);
});

test("release process groups related changes and distinguishes merge from deployment", () => {
  assert.match(processDoc, /Group related UI, CSS, image, and accessibility changes in one PR/);
  assert.match(processDoc, /Merge only after CI is green and the PR has explicit review approval/);
  assert.match(processDoc, /A GitHub merge or green PR CI alone is not proof of deployment/);
  assert.match(processDoc, /production deploy immediately/);
  assert.ok(processDoc.includes("/sitemap.xml"));
});

test("release documentation names the three current required CI job names", () => {
  for (const job of [
    "Validate project",
    "Delivery timeout API integration (isolated MongoDB)",
    "Scan for exposed secrets",
  ]) {
    assert.ok(workflow.includes(job), `CI workflow is missing expected job ${job}`);
    assert.ok(processDoc.includes(job), `Release process does not mention ${job}`);
  }
});

test("release process is transparent that branch protection requires owner-level setup", () => {
  assert.match(processDoc, /Repository branch protection could not be verified/);
  assert.match(processDoc, /no direct pushes/);
  assert.match(processDoc, /setting was deliberately not changed/);
});
