import test from "node:test";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { resolve } from "node:path";
import { pathToFileURL } from "node:url";

const moduleUrl = pathToFileURL(resolve("src/lib/email-safety.ts")).href;

function evaluateEmailSafety(env, expression) {
  const script = `
    import * as safety from ${JSON.stringify(moduleUrl)};
    const result = ${expression};
    process.stdout.write(JSON.stringify(result));
  `;
  const child = spawnSync(process.execPath, ["--experimental-strip-types", "--input-type=module", "-e", script], {
    encoding: "utf8",
    env: {
      ...process.env,
      RENDER_SERVICE_ID: "",
      PR381_PREVIEW_EMAIL_ALLOWLIST: "",
      ...env
    }
  });
  assert.equal(child.status, 0, child.stderr || "email safety runtime check failed");
  return JSON.parse(child.stdout);
}

test("preview with missing allowlist blocks every recipient", () => {
  assert.equal(evaluateEmailSafety(
    { RENDER_SERVICE_ID: "srv-dbrujpmq1p3s73e7ditg" },
    'safety.isPreviewEmailRecipientAllowed("qa@example.test")'
  ), false);
});

test("preview allowlist permits only exact addresses, case-insensitively", () => {
  assert.equal(evaluateEmailSafety(
    {
      RENDER_SERVICE_ID: "srv-dbrujpmq1p3s73e7ditg",
      PR381_PREVIEW_EMAIL_ALLOWLIST: "qa@example.test, other@example.test"
    },
    'safety.isPreviewEmailRecipientAllowed(" QA@EXAMPLE.TEST ")'
  ), true);
  assert.equal(evaluateEmailSafety(
    {
      RENDER_SERVICE_ID: "srv-dbrujpmq1p3s73e7ditg",
      PR381_PREVIEW_EMAIL_ALLOWLIST: "qa@example.test"
    },
    'safety.isPreviewEmailRecipientAllowed("customer@example.test")'
  ), false);
});

test("other Render services are not treated as PR #381 preview", () => {
  assert.equal(evaluateEmailSafety(
    { RENDER_SERVICE_ID: "srv-another-service" },
    'safety.isPreviewEmailRecipientAllowed("customer@example.test")'
  ), true);
});

test("preview email links are rewritten to the preview host only in the preview service", () => {
  assert.equal(evaluateEmailSafety(
    { RENDER_SERVICE_ID: "srv-dbrujpmq1p3s73e7ditg" },
    'safety.rewritePreviewEmailLinks("https://kejetiaonlinemall.com/account https://kejetia-market.onrender.com/orders")'
  ), "https://kejetia-market-pr-381.onrender.com/account https://kejetia-market-pr-381.onrender.com/orders");

  assert.equal(evaluateEmailSafety(
    { RENDER_SERVICE_ID: "srv-another-service" },
    'safety.rewritePreviewEmailLinks("https://kejetiaonlinemall.com/account")'
  ), "https://kejetiaonlinemall.com/account");
});
