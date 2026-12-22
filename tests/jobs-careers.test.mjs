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
  const itemRoute = read("src/app/api/jobs/drafts/[id]/route.ts");
  assert.ok(route.includes('status: "draft"'));
  assert.ok(route.includes('paymentStatus: "unpaid"'));
  assert.ok(route.includes("ownerId: user._id"));
  assert.ok(itemRoute.includes("DELETE"));
});

test("Jobs & Careers public listing endpoint returns verified paid or approved official, published, unexpired vacancies", () => {
  const route = read("src/app/api/jobs/route.ts");
  assert.ok(route.includes('db.collection("job_vacancies")'));
  assert.ok(route.includes('status: "published"'));
  assert.ok(route.includes('paymentStatus: "verified"'));
  assert.ok(route.includes("expiresAt"));
  assert.ok(route.includes("projection"));
});

test("Jobs & Careers UI exposes seeker, hirer, and private draft workflows", () => {
  const page = read("src/app/jobs/JobsCareersClient.tsx");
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

test("Jobs payment activation is provider-verified, idempotent and webhook-driven", () => {
  const initialize = read("src/app/api/jobs/payments/initialize/route.ts");
  const verify = read("src/app/api/jobs/payments/verify/route.ts");
  const webhook = read("src/app/api/payments/paystack/webhook/route.ts");
  const activation = read("src/lib/jobs-careers-payments.ts");
  assert.ok(initialize.includes('metadata: { purpose: "jobs_careers"'));
  assert.ok(verify.includes('/transaction/verify/'));
  assert.ok(verify.includes("activateVerifiedJobsCareersPayment"));
  assert.ok(webhook.includes('reference.startsWith("jobs-seeker-")'));
  assert.ok(webhook.includes('reference.startsWith("jobs-hirer-")'));
  assert.ok(activation.includes('status: "verified"'));
  assert.ok(activation.includes('status: "published"'));
  assert.ok(activation.includes("withTransaction"));
  assert.ok(activation.includes("payment.amountSubunit"));
});

test("Private CV upload and download enforce ownership and private storage", () => {
  const upload = read("src/app/api/jobs/cv/route.ts");
  const download = read("src/app/api/jobs/cv/[id]/route.ts");
  assert.ok(upload.includes('process.env.R2_PRIVATE_BUCKET_NAME'));
  assert.ok(upload.includes('db.collection("job_cv_files")'));
  assert.ok(upload.includes("ownerId: user._id"));
  assert.ok(upload.includes("MAX_FILE_BYTES = 10 * 1024 * 1024"));
  assert.ok(download.includes('file.ownerId'));
  assert.ok(download.includes('collection("job_applications").findOne'));
  assert.ok(download.includes('"Cache-Control": "no-store, private"'));
  assert.ok(download.includes('"X-Content-Type-Options": "nosniff"'));
});

test("Super Admin Jobs private inspection requires recent MFA, a reason, and fail-closed access logging", () => {
  const inspect = read("src/app/api/super-admin/accounts/[id]/jobs/route.ts");
  const cv = read("src/app/api/super-admin/accounts/[id]/jobs/cv/[fileId]/route.ts");
  assert.ok(inspect.includes('getCurrentSuperAdmin({ requireRecentMfa: true })'));
  assert.ok(inspect.includes("REASON_MIN_LENGTH = 10"));
  assert.ok(inspect.includes('collection("admin_private_record_access_log")'));
  assert.ok(inspect.includes("Private-record access logging is unavailable; no draft content was returned."));
  assert.ok(inspect.includes('collection("job_applications")'));
  assert.ok(cv.includes('getCurrentSuperAdmin({ requireRecentMfa: true })'));
  assert.ok(cv.includes("targetRecordId: file._id"));
  assert.ok(cv.includes("no CV bytes were returned"));
});

test("Jobs applications are private, duplicate-safe, owner-scoped and notify both parties", () => {
  const route = read("src/app/api/jobs/applications/route.ts");
  assert.ok(route.includes('createIndex({ vacancyId: 1, applicantId: 1 }, { unique: true'));
  assert.ok(route.includes('applicationMethods: "kejetia"'));
  assert.ok(route.includes("You cannot apply to your own vacancy."));
  assert.ok(route.includes("job_application_received"));
  assert.ok(route.includes("job_application_submitted"));
  assert.ok(route.includes('status === "withdrawn"'));
  assert.ok(route.includes("employerId: user._id"));
});

test("Jobs expiry cron is authenticated, idempotent and expires records without grace", () => {
  const route = read("src/app/api/cron/expire-jobs-careers/route.ts");
  const workflow = read(".github/workflows/expire-jobs-careers.yml");
  assert.ok(route.includes("timingSafeEqual"));
  assert.ok(route.includes("7 * DAY_MS"));
  assert.ok(route.includes("expiryNoticeSentAt"));
  assert.ok(route.includes('status: "expired"'));
  assert.ok(route.includes("notifications"));
  assert.ok(workflow.includes("https://kejetia-market.onrender.com/api/cron/expire-jobs-careers"));
  assert.ok(workflow.includes("Authorization: Bearer $CRON_SECRET"));
});

test("Jobs and Careers is discoverable from the existing account workspace", () => {
  const workspace = read("src/components/WorkspaceMenuContent.tsx");
  assert.ok(workspace.includes('href: "/jobs"'));
  assert.ok(workspace.includes("Jobs & Careers"));
});

test("Jobs renewals extend eligible paid profiles and vacancies transactionally", () => {
  const initialize = read("src/app/api/jobs/payments/initialize/route.ts");
  const activation = read("src/lib/jobs-careers-payments.ts");
  const mine = read("src/app/api/jobs/my/route.ts");
  assert.ok(initialize.includes("profileId"));
  assert.ok(initialize.includes("vacancyIds"));
  assert.ok(activation.includes("isProfileRenewal"));
  assert.ok(activation.includes("isVacancyRenewal"));
  assert.ok(activation.includes("getJobExpiryDate(base)"));
  assert.ok(mine.includes('collection("job_seeker_profiles")'));
  assert.ok(mine.includes('collection("job_vacancies")'));
});

test("Find Candidates exposes only active, paid, opted-in profiles and omits private CV/contact data", () => {
  const route = read("src/app/api/jobs/candidates/route.ts");
  assert.ok(route.includes('status: "active"'));
  assert.ok(route.includes('paymentStatus: "verified"'));
  assert.ok(route.includes("discoverable: true"));
  assert.ok(route.includes("expiresAt: { $gt: now }"));
  assert.ok(!route.includes("cvFileId:"));
  assert.ok(!route.includes("email:"));
});

test("Jobs autosave is server-confirmed and uses versioned writes", () => {
  const page = read("src/app/jobs/JobsCareersClient.tsx");
  const drafts = read("src/app/api/jobs/drafts/[id]/route.ts");
  assert.ok(page.includes("setTimeout(() => { void saveDraft(true); }, 1200)"));
  assert.ok(page.includes("lastSavedSnapshotRef"));
  assert.ok(page.includes("Autosaved privately at"));
  assert.ok(drafts.includes("expectedVersion"));
  assert.ok(drafts.includes("currentVersion"));
});

test("Official Kejetia vacancies are fee-exempt only through trusted admin creation and moderation", () => {
  const create = read("src/app/api/super-admin/jobs/route.ts");
  const moderate = read("src/app/api/super-admin/jobs/[id]/route.ts");
  const dashboard = read("src/app/super-admin/page.tsx");
  assert.ok(create.includes('getCurrentSuperAdmin({ requireRecentMfa: true })'));
  assert.ok(create.includes("KEJETIA_OFFICIAL_EMPLOYER_USER_ID"));
  assert.ok(create.includes("isOfficial: true"));
  assert.ok(create.includes('paymentStatus: "exempt"'));
  assert.ok(create.includes('status: "under_review"'));
  assert.ok(create.includes("admin_audit_log"));
  assert.ok(moderate.includes('status !== "under_review"'));
  assert.ok(moderate.includes("getJobExpiryDate(now)"));
  assert.ok(moderate.includes("admin_audit_log"));
  assert.ok(dashboard.includes('href: "/super-admin/jobs"'));
});

test("Public vacancy search cannot override payment or trusted official eligibility filters", () => {
  const route = read("src/app/api/jobs/route.ts");
  assert.ok(route.includes('$and: [{ $or: [{ paymentStatus: "verified" }, { isOfficial: true, paymentStatus: "exempt" }] }]'));
  assert.ok(route.includes('(filter.$and as Record<string, unknown>[]).push'));
  assert.ok(!route.includes('filter.$or = [{ title: pattern }'));
  const applications = read("src/app/api/jobs/applications/route.ts");
  assert.ok(applications.includes('{ isOfficial: true, paymentStatus: "exempt" }'));
});

test("Account governance UI exposes the audited Jobs private-record inspection workflow", () => {
  const client = read("src/app/super-admin/accounts/AccountsGovernanceClient.tsx");
  assert.ok(client.includes("Inspect Jobs & Careers private records"));
  assert.ok(client.includes("/jobs/cv/"));
  assert.ok(client.includes("minimum 10 characters"));
  assert.ok(client.includes("Audited CV download"));
});

test("Jobs & Careers is reachable from the shared storefront workspace menu", () => {
  const menu = read("src/components/WorkspaceMenuContent.tsx");
  assert.ok(menu.includes('href: "/jobs"'));
  assert.ok(menu.includes('label: "Jobs & Careers"'));
  assert.ok(menu.includes("BriefcaseBusiness"));
});

test("Jobs and Careers is available from desktop and mobile category rails in all storefront languages", () => {
  const home = read("src/app/HomePageClient.tsx");
  const mobile = read("src/components/mobile/MobileCategoryRail.tsx");
  assert.ok(home.includes('href="/jobs"'));
  assert.ok(home.includes('jobsCareers: "Jobs & Careers"'));
  assert.ok(home.includes('jobsCareers: "Adwuma ne Adwumayɛ"'));
  assert.ok(home.includes('jobsCareers: "Emplois et carrières"'));
  assert.ok(mobile.includes("serviceLabel"));
  assert.ok(mobile.includes('router.push("/jobs")'));
});

test("Super Admin account timeline includes Jobs vacancies, applications and payment events", () => {
  const activity = read("src/app/api/super-admin/accounts/activity/route.ts");
  const registry = read("src/lib/super-admin/user-activity-sources.ts");
  assert.ok(activity.includes('collection("job_vacancies")'));
  assert.ok(activity.includes('collection("job_applications")'));
  assert.ok(activity.includes('collection("job_careers_payments")'));
  assert.ok(activity.includes("jobsCareersVacancies"));
  assert.ok(registry.includes('id: "job_vacancies"'));
  assert.ok(registry.includes('id: "jobs_careers_payments"'));
});

test("Jobs landing page has server-rendered SEO metadata and sitemap inclusion", () => {
  const page = read("src/app/jobs/page.tsx");
  const sitemap = read("src/app/sitemap.ts");
  assert.ok(page.includes('title: "Jobs & Careers in Ghana | Kejetia Online Mall"'));
  assert.ok(page.includes('canonical: "https://kejetiaonlinemall.com/jobs"'));
  assert.ok(page.includes("JobsCareersClient"));
  assert.ok(sitemap.includes('{ path: "/jobs", changeFrequency: "daily", priority: 0.8 }'));
});

test("Vacancy salary disclosure, deadline and public contact are validated at checkout and output", () => {
  const initialize = read("src/app/api/jobs/payments/initialize/route.ts");
  const activation = read("src/lib/jobs-careers-payments.ts");
  const publicRoute = read("src/app/api/jobs/route.ts");
  const applications = read("src/app/api/jobs/applications/route.ts");
  assert.ok(initialize.includes("salaryDisclosure"));
  assert.ok(initialize.includes("JOBS_SALARY_RANGE_INVALID") || initialize.includes("Check salary values"));
  assert.ok(activation.includes("JOBS_VACANCY_DEADLINE_PASSED"));
  assert.ok(activation.includes("benefits:"));
  assert.ok(activation.includes("contractType:"));
  assert.ok(publicRoute.includes("validHttpsUrl"));
  assert.ok(publicRoute.includes("validEmail"));
  assert.ok(publicRoute.includes("applicationsClosed"));
  assert.ok(applications.includes("deadline: { $gt: now }"));
});
