# Production Super Admin bootstrap — activation checklist

## Current status

The workflow `.github/workflows/production-super-admin-bootstrap.yml` is intentionally disabled with `if: false`. It cannot create an account, connect to MongoDB, or expose its configured secrets while this condition remains in place. Do not remove this guard as part of this preparation change.

## Required before a separate activation change

1. Create the GitHub Actions Environment named `super-admin-production` in repository settings.
2. Configure **required reviewers** for that environment, using an independent authorized reviewer where supported. Verify the protection is saved and visible in the environment settings; do not infer protection merely because the environment exists.
3. Add only the required production secrets to that environment:
   - `SUPER_ADMIN_BOOTSTRAP_MONGODB_URI` — production MongoDB URI whose path targets exactly `KejetiaMarket`
   - `SUPER_ADMIN_BOOTSTRAP_SECRET` — at least 32 characters
   - `SUPER_ADMIN_BOOTSTRAP_PASSWORD` — unique initial password of 14–128 characters
   - `SUPER_ADMIN_MFA_ENCRYPTION_KEY` — Base64-encoded 32-byte key
4. Do not add the staging URI or use staging credentials for production. Never paste secrets into pull requests, issue comments, logs, or chat.
5. Confirm the bootstrap script and its audit behavior are still correct on the reviewed commit. It refuses to create an account if any Super Admin account already exists.
6. Make a **separate pull request** to remove the hard-disabled `if: false` only after the environment protection has been independently verified. Review and merge that activation change separately.
7. Only after activation has been merged and all checks pass, explicitly authorize a production run. The workflow dispatch confirmation must be checked. Do not run it as part of setup or CI validation.
8. After successful account creation, sign in at `/super-admin/login`, enroll authenticator-based MFA, verify access, and remove `SUPER_ADMIN_BOOTSTRAP_SECRET` from the production environment. Handle the initial password through the approved secret-management process.

## Safety properties in this draft

- Workflow dispatch only; no automatic push, pull-request, or deployment trigger.
- Job is hard-disabled until a separate reviewed activation change.
- Production database name is fixed to case-sensitive `KejetiaMarket`.
- Production URI is referenced only by the final bootstrap step.
- Third-party actions are pinned to reviewed commit SHAs.
- Explicit production confirmation defaults to false.
- The workflow does not configure environment reviewers itself. That must be done and verified in GitHub settings before activation.

## Scope

This draft adds workflow/documentation only. It does not run bootstrap, connect to any database, create the Super Admin account, alter Render settings, or deploy the application.
