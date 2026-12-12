# Security Policy

## Reporting a vulnerability

Do not report exploitable vulnerabilities in public issues. Use GitHub's private vulnerability reporting feature when enabled, or contact the project owner privately.

Include the affected URL or component, impact, reproduction steps, and relevant logs with secrets and personal data removed. Do not access other users' data, disrupt production, or publish proof-of-concept details before a fix is available.

## Response and remediation

Security reports should be acknowledged promptly, assessed for severity and impact, and handled with coordinated remediation. Critical issues affecting payments, authentication, personal data, or administrator access take priority.

## Security baseline

- Never commit API keys, payment secrets, database credentials, access tokens, or production environment files.
- Store secrets in the hosting platform and rotate credentials that may have been exposed.
- Require server-side authentication and authorization for every private operation.
- Validate server-side input, cap request sizes, and rate-limit sensitive endpoints.
- Verify payment webhooks cryptographically and make payment/order processing idempotent.
- Keep dependencies and GitHub Actions updated; run dependency and secret scans in CI.
- Do not log passwords, OTPs, session tokens, payment credentials, or unnecessary personal data.


## Privileged account operations

- Super Admin is a separate privileged identity, not a buyer/seller role in the normal user collection.
- MFA encryption keys must be generated as 32 random bytes and stored as base64 in the hosting secret manager. Never commit them or copy them into issue reports.
- Keep `SUPER_ADMIN_MFA_ENCRYPTION_KEY` stable. Newly encrypted MFA secrets use authenticated v2 ciphertext bound to the privileged account context. Existing v1 ciphertext remains readable for migration compatibility.
- To rotate the MFA encryption key, schedule a controlled migration: pause privileged sign-in, decrypt each existing MFA secret with the old key, re-encrypt with the new key, verify recovery codes and sign-in in staging, then atomically update the hosting secret. Do not simply replace the key in production; that can lock out the Super Admin.
- Sensitive Super Admin actions require password plus a fresh, single-use authenticator or recovery code. Step-up verification lasts 10 minutes; idle sessions expire after 30 minutes and absolute sessions after 8 hours.
- Staff creation and sensitive staff-management actions must require recent Super Admin MFA and a meaningful reason supplied by the operator. The server must validate the reason; client-side validation alone is insufficient.
- Staff audit records must consistently identify `actorType: "super_admin"` and `targetType: "staff_user"`, include the action and timestamp, and capture before-and-after role, permissions, and suspension state where applicable. Keep the staff mutation and its audit record in one MongoDB transaction so audit failure rolls back the mutation.
- Never store credentials, MFA codes, session tokens, or secrets in audit metadata. Restrict access to audit records and test both success and rollback paths.
- Account deletion uses a 30-day cancellation period. Scheduled cleanup anonymizes personal account data but preserves transaction/audit records needed for financial reconciliation and legal obligations. Cleanup is deferred while an order dispute or seller payout remains unresolved.
- The scheduled cleanup workflow requires the existing GitHub Actions secret `CRON_SECRET`, matching the Render service configuration. Never log or expose its value.

## Security headers

The production middleware adds a nonce-based Content Security Policy. Validate critical user journeys after deployment, especially payment redirects, product media, and any third-party scripts. Avoid weakening the policy globally to fix an isolated integration; add only the required origin after verifying it.
