# Super Admin MFA Verification Plan

**Status:** Automated component/invariant tests added; live end-to-end verification remains pending.  
**Scope:** TOTP enrollment, full-session issuance, recovery-code consumption, and revocation of pre-MFA sessions.  
**Environment:** Use an isolated staging deployment and disposable staging database only. Never run these steps against production data.

## 1. Prerequisites

- A staging deployment running the PR branch.
- A disposable MongoDB staging database with transaction support (replica set or compatible cluster).
- For staging, set `MFA_STAGING_MONGODB_URI` and `SUPER_ADMIN_BOOTSTRAP_DATABASE_NAME=kejetia_mfa_staging` on the isolated staging Render service. Do not add these staging settings to production.
- For an explicitly approved production provisioning window only, use `SUPER_ADMIN_BOOTSTRAP_MONGODB_URI`, set `SUPER_ADMIN_BOOTSTRAP_DATABASE_NAME` to the exact database named in that URI, and set `SUPER_ADMIN_BOOTSTRAP_ALLOW_PRODUCTION=true`. Never use the application `MONGODB_URI` implicitly. Verify the service and database target independently before enabling this path.
- `SUPER_ADMIN_MFA_ENCRYPTION_KEY` configured as a base64-encoded 32-byte random key.
- A temporary `SUPER_ADMIN_BOOTSTRAP_SECRET` of at least 32 characters, stored only in the staging server environment.
- Access to a TOTP-compatible authenticator app.
- Browser developer tools or an automated browser runner for checking cookies and protected endpoints.

Do not copy production account data, cookies, passwords, MFA keys, recovery codes, or secrets into test logs.

## 2. First-time provisioning and enrollment

1. Confirm `MFA_STAGING_MONGODB_URI` and `SUPER_ADMIN_BOOTSTRAP_DATABASE_NAME=kejetia_mfa_staging` are configured on the isolated staging service. In the staging service shell, run `npm run super-admin:bootstrap`. The script refuses to run unless exactly one explicit URI is set and the database name matches the URI. Enter the authorization key and password only at hidden terminal prompts.
2. Confirm the script refuses provisioning if a Super Admin account already exists.
3. Remove the temporary bootstrap secret from the staging environment after successful provisioning.
4. Open `/super-admin/login` and sign in with the staging account's password.
5. Confirm the app routes to `/super-admin/mfa/setup`, not the dashboard.
6. Before entering a valid authenticator code, request a protected Super Admin endpoint; it must return unauthenticated/401.
7. Submit an invalid six-digit code; enrollment must fail and no full session must be created.
8. Add the provided key to the authenticator app and submit a valid current TOTP code.
9. Confirm MFA enrollment succeeds, a full session is issued only after verification, and ten recovery codes are shown once.
10. Refresh or revisit the setup page; recovery codes must not be retrievable again from the server.

## 3. Normal sign-in and TOTP

1. Sign out.
2. Sign in with the correct password and leave the MFA field empty; the response must require MFA and must not authenticate the browser.
3. Submit an invalid TOTP; sign-in must fail without issuing a Super Admin session.
4. Submit a valid TOTP; sign-in must succeed and the protected dashboard endpoint must return authenticated.
5. Check the browser cookie is HTTP-only, Secure in production mode, and uses the separate Super Admin cookie name.
6. Confirm an ordinary buyer, seller, or staff session cannot access Super Admin endpoints.

## 4. Recovery-code single use

1. Sign out and sign in with the password plus one unused recovery code.
2. Confirm sign-in succeeds.
3. Sign out and attempt to use that same recovery code again.
4. Confirm it is rejected. Confirm an unused recovery code still works and is then rejected on its next use.
5. Confirm recovery-code values are not written to logs or audit events; only the count and non-sensitive event metadata may be logged.

## 5. Session revocation during MFA enrollment

Run this only in staging with a disposable test account/session fixture.

1. Create a synthetic, unprivileged pre-MFA session record for the staging Super Admin account and a matching staging-only cookie.
2. Begin and complete MFA enrollment with a valid TOTP code.
3. Confirm enrollment atomically deletes the pre-MFA Super Admin sessions and writes the `super_admin_mfa_enabled` audit event.
4. Reuse the pre-MFA cookie against the Super Admin session-status endpoint. It must be rejected.
5. Confirm a new full session can be created only after MFA has been enabled and verified.

## 6. Expiry, rate-limit, and failure cases

- Let an MFA setup session expire (10 minutes); setup endpoints must reject it.
- Submit more than the configured number of invalid enrollment attempts; subsequent attempts must be rate-limited.
- Send an oversized sign-in JSON request both with and without a Content-Length header; it must be rejected without reading an unbounded body.
- Supply spoofed `X-Forwarded-For` and `X-Real-IP` values while omitting `CF-Connecting-IP`; confirm requests share the fallback `unknown` IP bucket rather than trusting the spoofed values.
- Remove or misconfigure `SUPER_ADMIN_MFA_ENCRYPTION_KEY` in an isolated test deployment; enrollment/sign-in must fail closed rather than issuing a full session.
- Tamper with an encrypted TOTP secret in a disposable database; sign-in must fail closed.
- Verify setup and sign-in API responses use `Cache-Control: no-store`.

## 7. Evidence and exit criteria

Record the commit SHA, staging environment (without secrets), test date, results for each numbered case, and sanitized failure details. Do not save actual MFA seeds, session cookies, passwords, or recovery codes in test evidence.

Production approval requires all automated CI checks plus successful controlled execution of sections 2–6 in staging. The source-level assertions in `tests/super-admin-mfa.test.mjs` are not a substitute for running this live end-to-end procedure.
