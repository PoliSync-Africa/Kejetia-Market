import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

const read = (path) => readFile(new URL("../" + path, import.meta.url), "utf8");

test("PR #381 preview email delivery is closed by default and requires an exact allowlist", async () => {
  const source = await read("src/lib/email-safety.ts");
  assert.match(source, /RENDER_SERVICE_ID === PR381_PREVIEW_SERVICE_ID/);
  assert.match(source, /PR381_PREVIEW_EMAIL_ALLOWLIST \|\| ""/);
  assert.match(source, /return allowed\.includes\(recipient\)/);
  assert.match(source, /kejetia-market-pr-381\.onrender\.com/);
});

test("central Brevo sender blocks unapproved preview email before any network request", async () => {
  const source = await read("src/lib/brevo-email.ts");
  const guard = source.indexOf("isPr381PreviewEnvironment() && !isPreviewEmailRecipientAllowed(input.to)");
  const network = source.indexOf("await fetch(BREVO_API_URL");
  assert.ok(guard >= 0, "central email sender must enforce preview recipient isolation");
  assert.ok(network > guard, "recipient guard must run before the Brevo network request");
  assert.match(source, /rewritePreviewEmailLinks\(input\.htmlContent\)/);
  assert.match(source, /rewritePreviewEmailLinks\(input\.textContent\)/);
});

test("suppressed preview order emails are marked skipped instead of retried", async () => {
  const source = await read("src/lib/order-notifications.ts");
  assert.match(source, /error instanceof PreviewEmailDeliverySuppressedError/);
  assert.match(source, /status: "skipped", skippedAt: new Date\(\)/);
  assert.match(source, /getEmailBaseUrl\("app"\)/);
});

test("seller confirmation emails use the environment-aware site URL", async () => {
  const source = await read("src/lib/seller-confirmation-email.ts");
  assert.match(source, /getEmailBaseUrl\("site"\)/);
  assert.doesNotMatch(source, /NEXT_PUBLIC_SITE_URL \|\| "https:\/\/kejetiaonlinemall\.com"/);
});

test("CI runs on pull requests targeting the PR #381 preview branch", async () => {
  const source = await read(".github/workflows/ci.yml");
  assert.match(source, /pull_request:\s*\n\s+branches: \[main, fix\/payment-ledger-recovery-status, perf\/mobile-pagespeed-optimization\]/);
});
