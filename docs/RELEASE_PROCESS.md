# Kejetia Market release process

## Goal

Ship related changes as one reviewable pull request, validate them in a Render PR preview, then release to production after CI and review. Do not send a sequence of small fixes for the same page directly to the live shop.

## 1. Prepare a focused change

1. Create a topic branch from the latest `main`.
2. Group related UI, CSS, image, and accessibility changes in one PR. Split work only when there is a clear independent risk or owner.
3. Keep financial, authentication, private-document, and production-setting changes separate from visual cleanup.
4. Add regression tests for the bug being fixed. Do not edit unrelated code merely to make a patch look broader.

## 2. Validate the pull request

Before merge:

- Wait for all required CI jobs to finish successfully: tests, type-check, lint, production build, isolated integration tests, and exposed-secret scan.
- Open the Render PR preview. Use synthetic records and provider test mode; never use real buyer accounts, live payment credentials, real refunds, or production identity documents for testing.
- Verify the exact affected paths and their important adjacent flows.
- For UI changes, check desktop and mobile widths, loading/error states, focus/keyboard usage, and contrast. Attach preview URL and screenshots or a short checklist result to the PR.
- For checkout or financial changes, verify provider status handling, idempotent retry behaviour, order/ledger consistency, and safe failure handling.
- For privacy or account-deletion changes, confirm the object ownership boundary and ensure failure leaves enough metadata for retry/manual review.

## 3. Merge and deploy

1. Merge only after CI is green and the PR has explicit review approval.
2. The current Render service is configured for automatic deployment on a new `main` commit. A merge may therefore start a production deploy immediately; do not assume post-merge CI will gate that deploy.
3. Follow the exact deployment until Render reports `live`. A GitHub merge or green PR CI alone is not proof of deployment.
4. Run post-deploy smoke checks for the home page, `/robots.txt`, `/sitemap.xml`, `/api/health`, and the changed user journey. Public HTTP verification should be recorded with response status and time.
5. If a deploy fails or the smoke checks fail, pause subsequent releases and open a focused incident/rollback PR. Revert only with an explicit release decision.

## 4. Repository settings that still need owner-level enforcement

Repository branch protection could not be verified by the integration, so do not assume it is enabled. An owner should configure the `main` branch ruleset to:

- Require pull requests (no direct pushes).
- Require the three CI checks: `Validate project`, `Delivery timeout API integration (isolated MongoDB)`, and `Scan for exposed secrets`.
- Require branches to be up to date before merge and dismiss stale approvals on new commits.
- Disable force pushes and branch deletion on `main`.

For production deployment gating, review the Render service setting and decide whether automatic deploys should wait for successful checks rather than deploying immediately on commit. This setting was deliberately not changed as part of the code PR.

## 5. Emergency change exception

For a genuine production incident, keep the patch as small as possible, state why normal staging could not be used, run the available checks, obtain a second-person approval where possible, and complete the missing preview/smoke checks immediately after recovery. Record the reason in the PR; do not use the exception for normal design iteration.
