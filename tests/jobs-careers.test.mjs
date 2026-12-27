import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { fileURLToPath, pathToFileURL } from "node:url";
import { dirname, resolve } from "node:path";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const read = (path) => readFileSync(resolve(root, path), "utf8");

test("Jobs & Careers rules enforce the approved prices, term, notice and package size", async () => {
  const rules = await import(pathToFileURL(resolve(root, "src/lib/jobs-careers-rules.mjs")).href);
  assert.deepEqual(rules.JOBS_CAREERS_PRICING, {
    feesEnabled: false, seekerProfileGhs: 30, hirerPackageGhs: 50, validityDays: 60,
    expiryNoticeDays: 7, vacanciesPerPackage: 2
  });
  const paidAt = new Date("2026-12-22T00:00:00.000Z");
  assert.equal(rules.getJobExpiryDate(paidAt).toISOString(), "2027-02-20T00:00:00.000Z");
  assert.equal(rules.shouldSendExpiryNotice(new Date("2027-02-13T00:00:00.000Z"), new Date("2027-02-06T00:00:00.000Z")), true);
  assert.equal(rules.shouldSendExpiryNotice(new Date("invalid"), paidAt), false);
});

test("Draft APIs enforce authentication, owner scope, size limits, version checks and private no-store responses", () => {
  const collection = read("src/app/api/jobs/drafts/route.ts");
  const item = read("src/app/api/jobs/drafts/[id]/route.ts");
  assert.ok(collection.includes("getCurrentUser"));
  assert.ok(collection.includes('db.collection("job_drafts")'));
  assert.ok(collection.includes("ownerId: user._id"));
  assert.ok(collection.includes("readJsonObjectLimited"));
  assert.ok(collection.includes("MAX_DRAFTS_PER_USER"));
  assert.ok(collection.includes('"Cache-Control": "no-store, private"'));
  assert.ok(item.includes("expectedVersion"));
  assert.ok(item.includes("modifiedCount !== 1"));
  assert.ok(item.includes("ownerId: user._id"));
  assert.ok(item.includes("export async function DELETE"));
});

test("Public vacancy search only returns verified, published and unexpired records without private internals", () => {
  const route = read("src/app/api/jobs/route.ts");
  assert.ok(route.includes('status: "published"'));
  assert.ok(route.includes('paymentStatus: "verified"'));
  assert.ok(route.includes("expiresAt: { $gt: now }"));
  assert.ok(!route.includes("applicationEmail: 0"));
  assert.ok(!route.includes("applicationUrl: 0"));
  assert.ok(route.includes("privateNotes: 0"));
  assert.ok(route.includes("applicantIds: 0"));
  assert.ok(route.includes("ownerId: 0"));
});

test("Jobs & Careers publishing is free until further notice and validates saved drafts before bypassing checkout", () => {
  const route = read("src/app/api/jobs/payments/initialize/route.ts");
  assert.ok(route.includes("JOBS_CAREERS_PRICING.seekerProfileGhs"));
  assert.ok(route.includes("JOBS_CAREERS_PRICING.hirerPackageGhs"));
  assert.ok(route.includes("JOBS_CAREERS_PRICING.feesEnabled"));
  assert.ok(route.includes("feeWaived: true"));
  assert.ok(route.includes("free: true, published: true"));
  assert.ok(route.includes("PAYSTACK_SECRET_KEY"));
  assert.ok(route.includes("applicationMethods"));
  assert.ok(route.includes("HTTPS application URL"));
  assert.ok(route.includes("A Jobs & Careers payment is already unresolved"));
});

test("Payment verification binds reference, amount, currency, customer and owner before transactional activation", () => {
  const route = read("src/app/api/jobs/payments/verify/route.ts");
  const activation = read("src/lib/jobs-careers-activation.mjs");
  for (const expected of [
    "getCurrentUser", "payment.amountSubunit", 'toUpperCase() !== "GHS"',
    "transaction.customer?.email", "withTransaction", 'status: "verified"',
    'status: "published"', 'paymentStatus: "verified"', "job_seeker_profiles"
  ]) assert.ok((route + activation).includes(expected), "missing payment safety assertion: " + expected);
});

test("Payment callback always verifies server-side and does not trust the browser return alone", () => {
  const page = read("src/app/jobs/payment/callback/page.tsx");
  assert.ok(page.includes('"/api/jobs/payments/verify"'));
  assert.ok(page.includes("credentials: \"same-origin\""));
  assert.ok(page.includes("Nothing has been activated"));
  assert.ok(page.includes("Retry verification"));
});

test("Built-in applications require an active profile, a live vacancy, owner checks and duplicate protection", () => {
  const route = read("src/app/api/jobs/[id]/applications/route.ts");
  assert.ok(route.includes('applicationMethods: "kejetia"'));
  assert.ok(route.includes('status: "active"'));
  assert.ok(route.includes('paymentStatus: "verified"'));
  assert.ok(route.includes("You cannot apply to your own vacancy"));
  assert.ok(route.includes("job_applications_vacancy_applicant_unique"));
  assert.ok(route.includes("job_application_access_log"));
  assert.ok(route.includes("no private application details were returned"));
});

test("Super Admin private draft inspection requires recent MFA and fails closed if access logging fails", () => {
  const route = read("src/app/api/super-admin/accounts/[id]/jobs/route.ts");
  assert.ok(route.includes("getCurrentSuperAdmin({ requireRecentMfa: true })"));
  assert.ok(route.includes("admin_private_record_access_log"));
  assert.ok(route.indexOf("insertOne({") < route.indexOf("return NextResponse.json({\n    account:"));
  assert.ok(route.includes("no draft content was read or returned"));
  assert.ok(route.includes("coverage"));
});

test("Application status changes retain an auditable status history for Super Admin inspection", () => {
  const route = read("src/app/api/jobs/[id]/applications/route.ts");
  const admin = read("src/app/api/super-admin/accounts/[id]/jobs/route.ts");
  assert.ok(route.includes('statusHistory: [{ status: "submitted", actorId: applicant._id, at: now }]'));
  assert.ok(route.includes("$push: { statusHistory: { status, actorId: employer._id, at: new Date() } }"));
  assert.ok(admin.includes("Array.isArray(item.statusHistory)"));
  assert.ok(admin.includes("actorId: record.actorId instanceof ObjectId"));
});
test("Super Admin Jobs inspection lists private CV metadata without exposing storage keys", () => {
  const route = read("src/app/api/super-admin/accounts/[id]/jobs/route.ts");
  assert.ok(route.includes('db.collection("job_cv_files").find({ ownerId: accountId }'));
  assert.ok(route.includes("projection: { storageKey: 0 }"));
  assert.ok(route.includes("cvFiles: cvFiles.map"));
  assert.ok(route.includes("admin_private_record_access_log"));
});
test("Expiry notices catch up after a missed daily cron run without sending notices for already-expired records", () => {
  const route = read("src/app/api/cron/jobs-expiry/route.ts");
  assert.ok(route.includes("expiresAt: { $gt: now, $lte: noticeEnd }"));
  assert.ok(route.includes("expiryNoticeSentAt: { $exists: false }"));
  assert.ok(route.includes("expires soon"));
  assert.ok(!route.includes("noticeStart"));
});

test("Expiry processing requires CRON_SECRET, deduplicates notices and expires records", () => {
  const route = read("src/app/api/cron/jobs-expiry/route.ts");
  assert.ok(route.includes("process.env.CRON_SECRET"));
  assert.ok(route.includes("timingSafeEqual"));
  assert.ok(route.includes("expiryNoticeSentAt"));
  assert.ok(route.includes('status: "expired"'));
  assert.ok(route.includes("discoverable: false"));
});

test("Expiry notice retries recover an already-inserted notification instead of duplicating it", () => {
  const route = read("src/app/api/cron/jobs-expiry/route.ts");
  assert.ok(route.includes('db.collection("notifications").findOne({'));
  assert.ok(route.includes('"metadata.vacancyId": vacancy._id.toString()'));
  assert.ok(route.includes('"metadata.profileId": profile._id.toString()'));
  assert.ok(route.includes('"metadata.expiresAt": vacancy.expiresAt'));
  assert.ok(route.includes('"metadata.expiresAt": profile.expiresAt'));
  assert.equal((route.match(/type: "job_vacancy_expiry_notice"/g) || []).length, 2);
  assert.equal((route.match(/type: "job_profile_expiry_notice"/g) || []).length, 2);
});

test("CV upload and download keep documents in a private bucket and audit access", () => {
  const upload = read("src/app/api/jobs/cv/route.ts");
  const download = read("src/app/api/jobs/cv/[id]/route.ts");
  assert.ok(upload.includes("R2_PRIVATE_BUCKET_NAME"));
  assert.ok(upload.includes("application/pdf"));
  assert.ok(upload.includes('privateDocument: "true"'));
  assert.ok(download.includes("R2_PRIVATE_BUCKET_NAME"));
  assert.ok(download.includes("admin_private_record_access_log"));
  assert.ok(download.includes("job_application_access_log"));
  assert.ok(download.includes("no file content was returned"));
});

test("Automatic renewal requires explicit consent, uses Paystack reusable authorisation and supports opt-out", () => {
  const initialize = read("src/app/api/jobs/payments/initialize/route.ts");
  const activation = read("src/lib/jobs-careers-activation.mjs");
  const worker = read("src/app/api/cron/jobs-auto-renew/route.ts");
  const preferences = read("src/app/api/jobs/auto-renew/route.ts");
  const workflow = read(".github/workflows/jobs-careers-expiry.yml");
  assert.ok(initialize.includes("autoRenewRequested = parsed.value.autoRenew === true"));
  assert.ok(activation.includes("transaction.authorization?.reusable === true"));
  assert.ok(activation.includes("autoRenewRequested"));
  assert.ok(worker.includes("/transaction/charge_authorization"));
  assert.ok(worker.includes("JOBS_RENEWAL_TARGET_CHANGED"));
  assert.ok(worker.includes("expiresAt: { $gt: now, $lte: end }"), "auto-renewal should catch up after a missed daily run");
  assert.ok(!worker.includes("$gt: start"), "auto-renewal must not rely on a single 7-to-8-day window");
  assert.ok(preferences.includes("parsed.value.enabled !== false"));
  assert.ok(preferences.includes("authorizationCode"));
  assert.ok(workflow.includes("/api/cron/jobs-auto-renew"));
});

test("Official Kejetia vacancies are created by recent-MFA Super Admins and explicitly fee-exempt", () => {
  const route = read("src/app/api/super-admin/jobs/route.ts");
  assert.ok(route.includes("getCurrentSuperAdmin({ requireRecentMfa: true })"));
  assert.ok(route.includes("officialFeeExempt: true"));
  assert.ok(route.includes('employerName: "Kejetia Online Mall"'));
  assert.ok(route.includes("admin_private_record_access_log"));
});

test("Jobs & Careers UI uses job seeker and employer entry points and reveals fees only after workflow selection", () => {
  const page = read("src/app/jobs/page.tsx");
  assert.ok(page.includes("Job seeker"));
  assert.ok(page.includes("<h1>Find work.<br/>Build your <em>future.</em></h1>"), "hero matches the approved Jobs preview headline");
  assert.ok(page.includes("Discover amazing job opportunities in Ghana"), "hero copy explains the job-seeker value proposition");
  assert.ok(page.includes("Employer"));
  assert.ok(page.includes("Publish a vacancy"));
  assert.ok(page.includes("Allow employers to discover my profile"));
  assert.ok(page.includes("shared with employers only when you apply"));
  assert.ok(!page.includes("Allow hirers"));
  assert.ok(!page.includes("shared with hirers"));
  assert.ok(page.includes("setWorkflowStarted(true)"));
  assert.ok(!page.includes("autoRenewProfileRequested"), "free profiles must not request paid automatic renewal");
  assert.ok(!page.includes("autoRenewVacanciesRequested"), "free vacancies must not request paid automatic renewal");
  assert.ok(!page.includes("autoRenew: autoRenewProfileRequested"));
  assert.ok(!page.includes("autoRenew: autoRenewVacanciesRequested"));
  assert.ok(page.includes("{workflowStarted && <div className=\"jobs-workflow-fee\""));
  assert.ok(!page.includes("jobs-pricing"));
  assert.ok(page.includes("Save draft"));
  assert.ok(page.includes("900"));
  assert.ok(page.includes("Autosaved privately"));
  assert.ok(page.includes("Free until further notice"));
  assert.ok(page.includes("Publish profile free"));
  assert.ok(page.includes("Publish vacancy free"));
  assert.doesNotMatch(page, /GH₵30|GH₵50|Profile activation|Vacancy package/);
  assert.ok(page.includes("JobApplicationForm"));
  assert.ok(page.includes("/api/jobs/drafts"));
});

test("Jobs storefront leads with public listings and opens a clear post-type chooser", () => {
  const page = read("src/app/jobs/page.tsx");
  const listings = page.indexOf('id="jobs-listings"');
  const workflow = page.indexOf('className="jobs-workspace-grid"');
  assert.ok(listings >= 0 && workflow > listings, "public job listings should appear before profile/vacancy forms");
  assert.ok(page.includes('onClick={() => setPostChooserOpen(true)}'), "Post should open the chooser");
  assert.ok(page.includes("What would you like to post?"));
  assert.ok(page.includes("I am looking for work"));
  assert.ok(page.includes("I am hiring"));
  assert.ok(page.includes('aria-modal="true"'));
  assert.ok(page.includes('event.key === "Escape"'), "posting dialog closes on Escape");
  assert.ok(page.includes("previousFocus?.focus()"), "posting dialog restores focus on close");
  assert.ok(page.includes("event.shiftKey && document.activeElement === first"), "posting dialog traps reverse keyboard focus");
  assert.ok(page.includes('className="jobs-filter-sidebar"'));
  for (const tab of ['"full-time"', '"part-time"', '"remote"', '"internship"', '"contract"', '"freelance"']) assert.ok(page.includes(tab), "missing job-type tab " + tab);
  assert.ok(page.includes('arrangement === "fully-remote"'), "remote filter accepts the canonical fully-remote value");
  assert.ok(page.includes('aria-label="Filter by job category"'), "category filter is wired to state");
  assert.ok(page.includes('aria-label="Filter by district or town"'), "district/town filter is wired to state");
  assert.ok(page.includes('setCategoryFilter("all")') && page.includes('setDistrictFilter("all")'), "clear filters resets category and district");
  assert.ok(page.includes('JOB_CATEGORIES.map') && page.includes('districtOptions.map'), "category and location options are rendered");
  assert.ok(page.includes("visibleJobs.length"), "result count and empty state use the filtered result set");
  assert.ok(page.includes('aria-label="Advanced job filters"'), "advanced filters are grouped accessibly");
  assert.ok(page.includes('aria-label="Filter by location"'), "jobs can be filtered by location");
  assert.ok(page.includes('aria-label="Filter by employment type"'), "jobs can be filtered by employment type");
  assert.ok(page.includes('aria-label="Filter by work arrangement"'), "jobs can be filtered by work arrangement");
  assert.ok(page.includes("locationFilter") && page.includes("employmentTypeFilter") && page.includes("workplaceFilter"), "advanced filters combine with existing tabs and keyword search");
  assert.ok(page.includes("Clear Filters"), "users can clear all advanced filters");
  assert.ok(page.includes('aria-label="Filter by Ghana region"'), "jobs can be filtered across Ghana's regions");
  assert.ok(page.includes('aria-label="Filter by minimum monthly salary"'), "jobs can be filtered by minimum salary");
  assert.ok(page.includes('aria-label="Filter by maximum monthly salary"'), "jobs can be filtered by maximum salary");
  assert.ok(page.includes('job.salaryDisclosure !== "not_disclosed"'), "salary filters do not rely on undisclosed pay");
  assert.ok(page.includes('salaryMin: vacancy.salaryMin ?? ""') && page.includes('salaryMax: vacancy.salaryMax ?? ""'), "salary ranges survive renewal-draft creation");
  assert.ok(page.includes('Salary visibility'), "employers can control salary disclosure");
  const rules = read("src/lib/jobs-careers-rules.mjs");
  assert.ok(rules.includes('Minimum salary cannot exceed maximum salary.'), "invalid salary ranges are rejected");
  assert.ok(rules.includes('Salary must be between GH₵0 and GH₵1,000,000 per month.'), "salary inputs have bounded validation");
  const activation = read("src/lib/jobs-careers-activation.mjs");
  assert.ok(activation.includes('salaryMin: Number(content.salaryMin)'), "verified publication persists minimum salary");
  assert.ok(activation.includes('salaryMax: Number(content.salaryMax)'), "verified publication persists maximum salary");
  const publicJobsApi = read("src/app/api/jobs/route.ts");
  assert.ok(publicJobsApi.includes('delete publicItem.salaryMin') && publicJobsApi.includes('delete publicItem.salaryMax'), "undisclosed salary values are omitted from public API responses");
  assert.ok(!page.includes('listingTab === "recommended"'), "do not label arbitrary first-six results as personalised recommendations");
  const styles = read("src/app/jobs/jobs.css");
  assert.ok(styles.includes(".jobs-post-overlay"));
  assert.ok(styles.includes(".jobs-listing-tabs"));
});

test("Jobs storefront keeps the hero compact and exposes shortcuts instead of opening draft and account workspaces by default", () => {
  const page = read("src/app/jobs/page.tsx");
  const css = read("src/app/jobs/jobs.css");
  assert.ok(page.includes('className="jobs-shortcuts"'));
  assert.ok(page.includes("Talent directory"));
  assert.ok(page.includes("Create profile or vacancy"));
  assert.ok(!page.includes('>My drafts</button>'), "drafts should not have a standalone storefront shortcut");
  assert.ok(page.includes("Private drafts"));
  assert.ok(page.includes("Jobs applied for"));
  assert.ok(page.includes('signedIn === true && drafts.length > 0'), "private drafts appear only for signed-in users with existing drafts");
  assert.ok(page.includes('activeWorkspace === "work" && <div className="jobs-workspace-grid"'));
  assert.ok(page.includes('activeWorkspace === "account" && <section className="jobs-my-records"'));
  assert.ok(!page.includes('<span className="jobs-section-label">GET STARTED</span>'));
  assert.ok(!page.includes('<span className="jobs-section-label">YOUR WORK</span>'));
  assert.ok(!page.includes('<span className="jobs-section-label">YOUR ACCOUNT</span>'));
  assert.ok(css.includes(".jobs-shortcuts{"));
  assert.ok(css.includes("padding:22px 28px"));
  assert.ok(css.includes("@media(max-width:560px){.jobs-hero{padding:19px 16px"));
});

test("Applied jobs endpoint returns only the signed-in applicant's own application summaries", () => {
  const route = read("src/app/api/jobs/applied/route.ts");
  assert.ok(route.includes("getCurrentUser()"));
  assert.ok(route.includes("if (!applicant)"));
  assert.ok(route.includes("{ applicantId: applicant._id }"));
  assert.ok(route.includes("projection: { _id: 1, vacancyId: 1, status: 1, createdAt: 1, updatedAt: 1 }"), "return only explicit non-sensitive application summary fields");
  assert.ok(!route.includes("applicantContact: 1"));
  assert.ok(!route.includes("applicantProfile: 1"));
  assert.ok(!route.includes("coverLetter: 1"));
  assert.ok(route.includes("limit(100)"));
});

test("Jobs & Careers oversight is enabled in the Super Admin dashboard availability allowlist", () => {
  const dashboard = read("src/app/super-admin/page.tsx");
  assert.ok(dashboard.includes('"Audited access"'), "Audited access panels must be treated as available");
  assert.ok(dashboard.includes('href: "/super-admin/jobs"'));
  const route = read("src/app/api/super-admin/jobs/route.ts");
  assert.ok(route.includes("getCurrentSuperAdmin({ requireRecentMfa: true })"));
  assert.ok(route.includes("admin_private_record_access_log"));
});


test("Jobs routes use the dedicated storefront-style header and official mall logo", () => {
  const sharedUi = read("src/components/RouteAwareWorkspaceUi.tsx");
  assert.ok(sharedUi.includes('pathname !== "/jobs"'), "hide the global workspace header on the Jobs landing route");
  assert.ok(sharedUi.includes('!pathname.startsWith("/jobs/")'), "hide the global workspace header on nested Jobs routes too");
  const page = read("src/app/jobs/page.tsx");
  assert.match(page, /className="[^"]*\bjobs-header-identity\b/, "Jobs page retains its own left-side identity");
  assert.ok(page.includes('alt="KEJETIA MARKET ONLINE SHOPPING MALL"'), "Jobs page uses the official horizontal mall logo");
});

test("Jobs & Careers header uses a single-line wordmark and working storefront-style controls", () => {
  const page = read("src/app/jobs/page.tsx");
  const css = read("src/app/jobs/jobs.css");
  assert.match(page, /className="[^"]*\bjobs-mall-header\b/, "Jobs header keeps the stable root class while allowing shared layout classes");
  assert.ok(!page.includes('src="/kejetia-logo-square-512.png"'), "avoid a second logo lockup beside the one-line wordmark");
  assert.ok(page.includes('placeholder="Search jobs by title, skills, company..."'));
  assert.ok(!page.includes("Back to shopping"), "the redundant Back to shopping link is removed");
  assert.ok(page.includes("jobs-header-identity"), "menu and one-line brand are grouped to prevent grid misalignment");
  assert.ok(page.includes('alt="KEJETIA MARKET ONLINE SHOPPING MALL"'), "brand uses the official horizontal mall logo");
  assert.ok(!page.includes("<b>Kejetia</b><strong>Online Mall</strong>"), "stacked duplicate brand text is removed");
  assert.ok(page.includes('<MarketplaceMessagesLink authenticated={signedIn === true}'), "Jobs header uses the shared messages control");
  const messagesLink = read("src/components/MarketplaceMessagesLink.tsx");
  assert.ok(messagesLink.includes('authenticated ? "/messages" : "/account?returnTo=%2Fmessages"'), "Messages must route to the real messages experience");
  assert.ok(page.includes("<MarketplaceSupportMenu"), "Support uses the shared Shopping Mall support menu");
  assert.ok(page.includes('href="/account?returnTo=%2Faccount%3Fsection%3Dprofile&authReason=profile"'), "Profile opens the real account/profile flow");
  assert.ok(page.includes('href={signedIn === true ? "/?notifications=1" : "/account?returnTo=%2F%3Fnotifications%3D1&authReason=notifications"}'), "Notifications open the storefront notification panel or its sign-in flow");
  assert.ok(page.includes("jobs-language-menu"), "language control must expose selectable languages rather than static text");
  assert.ok(page.includes("<h1>Find work.<br/>Build your <em>future.</em></h1>"));
  assert.ok(page.includes("Discover amazing job opportunities in Ghana"));
  assert.ok(!page.includes("<h1>Find jobs. Build your future.</h1>"));
  assert.ok(page.includes("data-wizard-step"));
  assert.ok(page.includes("Step {formStep + 1} of {maxFormStep + 1}"));
  assert.ok(page.includes("formStep < maxFormStep"));
  assert.ok(page.includes("Save draft"), "draft save remains available at the final stage");
  assert.ok(css.includes(".jobs-mall-header{"));
  assert.ok(css.includes(".jobs-ai-assistant{"));
});

test("Jobs AI assistant is job-specific, rate-limited, bounded and does not claim vacancy availability", () => {
  const route = read("src/app/api/jobs/assistant/route.ts");
  const client = read("src/app/jobs/JobSearchAssistant.tsx");
  assert.ok(route.includes('consumeAiRateLimit(request, "jobs-search-assistant", 12)'));
  assert.ok(route.includes("readJsonObjectLimited(request, 8 * 1024)"));
  assert.ok(route.includes("process.env.GEMINI_API_KEY"));
  assert.ok(route.includes("Do not claim that a vacancy exists"));
  assert.ok(route.includes("Do not include product-shopping guidance"));
  assert.ok(route.includes('"Cache-Control": "no-store"'));
  assert.ok(client.includes('fetch("/api/jobs/assistant"'));
  assert.ok(client.includes("Search: {reply.searchQuery}"));
});

test("Job applications use a review step and explicit sharing consent before submission", () => {
  const form = read("src/app/jobs/JobApplicationForm.tsx");
  assert.ok(form.includes("Review before submitting"));
  assert.ok(form.includes("confirmProfile"));
  assert.ok(form.includes("confirmPrivacy"));
  assert.ok(form.includes("!confirmProfile || !confirmPrivacy"));
  assert.ok(form.includes("Additional information (optional)"));
});


test("Jobs front page uses high-contrast blue as primary with accessible orange actions and green positive states", () => {
  const css = read("src/app/jobs/jobs.css");
  assert.ok(css.includes("--jobs-navy:#102a4c"), "navy is the primary Jobs colour");
  assert.ok(css.includes("background:var(--jobs-navy)"), "the Jobs hero and career header are navy-led");
  assert.ok(css.includes("color:#fff"), "primary actions use white text");
  assert.ok(css.includes("--jobs-green: #168447"), "preserve Kejetia green for positive states");
  assert.ok(css.includes("background: #f3f6fb"), "use a light contrasting content background");
  assert.ok(css.includes("@media (max-width: 560px)"), "retain responsive mobile styling");
});


test("Jobs vacancy cards remain white and primary actions use high-contrast text", () => {
  const css = read("src/app/jobs/jobs.css");
  assert.ok(css.includes(".jobs-vacancy-card{background:#fff;color:#202124"), "vacancy cards use a clean white surface");
  assert.ok(css.includes(".jobs-page .jobs-button-primary") && css.includes("color:#fff"), "primary actions use white text");
  assert.ok(css.includes("--jobs-navy:#102a4c"), "navy provides a strong contrast colour");
});


test("secondary Jobs cards and dialogs keep white text on dark fills", () => {
  const css = read("src/app/jobs/jobs.css");
  for (const selector of [
    ".jobs-no-results", ".jobs-my-record-card", ".jobs-draft",
    ".jobs-application-form", ".jobs-payment-result", ".jobs-post-dialog"
  ]) assert.ok(css.includes(selector), "missing high-contrast styling for " + selector);
  assert.ok(css.includes("background:var(--jobs-navy)"), "navy is used for primary interactive elements");
  assert.ok(css.includes("color:#fff"), "primary interactive elements use white text");
});


test("Jobs location filters use the maintained 261-assembly Ghana region dataset", () => {
  const districts = read("src/lib/ghana-districts.ts");
  const page = read("src/app/jobs/page.tsx");
  assert.ok(districts.includes('"Greater Accra"') && districts.includes('"Western North"'));
  assert.ok(page.includes('GHANA_DISTRICTS_BY_REGION[regionFilter]'), "district options depend on the selected region");
  assert.ok(page.includes('districtFilter === "all"'), "region filter does not block district-name matches for free-text locations");
  const counts = [...districts.matchAll(/^  "[^"]+": \[([\s\S]*?)^\s*\],/gm)].map(match => [...match[1].matchAll(/"[^"]+"/g)].length);
  assert.equal(counts.length, 16, "all 16 regions are represented");
  assert.equal(counts.reduce((total, count) => total + count, 0), 261, "all 261 assemblies are represented");
});

test("workspace menu switches between Find Jobs and Shopping Mall based on the active route", () => {
  const menu = read("src/components/WorkspaceMenuContent.tsx");
  assert.ok(menu.includes("usePathname"), "workspace menu detects the active route");
  assert.ok(menu.includes('pathname === "/jobs" || pathname.startsWith("/jobs/")'), "Jobs routes, including nested pages, are recognized");
  assert.ok(menu.includes('label: "Shopping Mall", href: "/"'), "Jobs pages offer a Shopping Mall destination");
  assert.ok(menu.includes('label: "Find Jobs", href: "/jobs#jobs-listings"'), "Mall pages offer a Find Jobs destination");
  assert.ok(menu.includes("onNavigate={onNavigate}") || menu.includes("onClick={onNavigate}"), "navigation callback remains wired to close the menu");
});
