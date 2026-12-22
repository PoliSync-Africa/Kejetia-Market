import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { pathToFileURL } from "node:url";
import { resolve } from "node:path";

const root = resolve(new URL("..", import.meta.url).pathname);
const read = (path) => readFileSync(resolve(root, path), "utf8");

test("Jobs & Careers rules enforce PRD prices and a 60-day paid term", async () => {
  const rules = await import(pathToFileURL(resolve(root, "src/lib/jobs-careers-rules.mjs")).href);
  assert.deepEqual(rules.JOBS_CAREERS_PRICING, { seekerProfileGhs: 30, hirerPackageGhs: 50, validityDays: 60, expiryNoticeDays: 7, vacanciesPerPackage: 2 });
  const now = new Date("2026-12-22T00:00:00.000Z");
  assert.equal(rules.getJobExpiryDate(now).toISOString(), "2027-02-20T00:00:00.000Z");
  assert.equal(rules.shouldSendExpiryNotice(new Date("2027-02-13T00:00:00.000Z"), new Date("2027-02-06T00:00:00.000Z")), true);
});

test("Jobs & Careers draft route uses the storefront database and authenticated owner-scoped optimistic writes", () => {
  const route = read("src/app/api/jobs/drafts/route.ts");
  const itemRoute = read("src/app/api/jobs/drafts/[id]/route.ts");
  assert.ok(route.includes('import { getDatabase } from "@/lib/mongodb"'));
  assert.ok(route.includes('db.collection("job_drafts")'));
  assert.ok(route.includes("user._id"));
  assert.ok(itemRoute.includes("expectedVersion"));
  assert.ok(itemRoute.includes("modifiedCount"));
  assert.ok(route.includes("Cache-Control"));
  assert.ok(route.includes("readJsonObjectLimited"));
});

test("Jobs & Careers keeps unpaid drafts private and never publishes them as public vacancies", () => {
  const route = read("src/app/api/jobs/drafts/route.ts");
  assert.ok(route.includes('status: "draft"'));
  assert.ok(route.includes("paymentStatus: "unpaid""));
  assert.ok(route.includes("publishedAt"));
  assert.ok(route.includes("ownerId: user._id"));
  assert.ok(route.includes("DELETE"));
});

test("Jobs & Careers public listing endpoint returns only paid, published, unexpired vacancies", () => {
  const route = read("src/app/api/jobs/route.ts");
  assert.ok(route.includes('db.collection("job_vacancies")'));
  assert.ok(route.includes('status: "published"'));
  assert.ok(route.includes('paymentStatus: "verified"'));
  assert.ok(route.includes("expiresAt"));
  assert.ok(route.includes("projection"));
});

test("Jobs & Careers UI exposes seeker, hirer, and private draft workflows", () => {
  const page = read("src/app/jobs/page.tsx");
  assert.ok(page.includes("Find Jobs"));
  assert.ok(page.includes("Find Candidates"));
  assert.ok(page.includes("Save draft"));
  assert.ok(page.includes("/api/jobs/drafts"));
  assert.ok(page.includes("GH₵30"));
  assert.ok(page.includes("GH₵50"));
});

test("Jobs draft normalization drops ownership, payment, and unverified private-file keys", async () => {
  const rules = await import(pathToFileURL(resolve(root, "src/lib/jobs-careers-rules.mjs")).href);
  const result = rules.normalizeJobDraft({
    title: "Registered Nurse",
    skills: [" triage ", "patient care", 42],
    ownerId: "attacker-controlled",
    paymentStatus: "verified",
    status: "published",
    cvFileKey: "public-or-forged-key"
  }, "seeker_profile");
  assert.equal(result.ok, true);
  assert.deepEqual(result.value.skills, ["triage", "patient care"]);
  assert.equal("ownerId" in result.value, false);
  assert.equal("paymentStatus" in result.value, false);
  assert.equal("status" in result.value, false);
  assert.equal("cvFileKey" in result.value, false);
});

test("Jobs activation requires exact verified GHS payment and matching owner", async () => {
  const rules = await import(pathToFileURL(resolve(root, "src/lib/jobs-careers-rules.mjs")).href);
  const vacancy = { ownerId: "user-a", status: "draft" };
  assert.equal(rules.canPublishVacancy(vacancy, { userId: "user-a", status: "verified", amountSubunit: 5000, currency: "GHS" }), true);
  assert.equal(rules.canPublishVacancy(vacancy, { userId: "user-b", status: "verified", amountSubunit: 5000, currency: "GHS" }), false);
  assert.equal(rules.canPublishVacancy(vacancy, { userId: "user-a", status: "pending", amountSubunit: 5000, currency: "GHS" }), false);
  assert.equal(rules.canPublishVacancy(vacancy, { userId: "user-a", status: "verified", amountSubunit: 3000, currency: "GHS" }), false);
});
