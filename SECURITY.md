# Security Policy

## Reporting a vulnerability

Please do not report exploitable vulnerabilities in public issues. Contact the repository maintainers privately through GitHub's private vulnerability reporting feature, if enabled, or contact the project owner directly.

Include the affected URL or component, impact, reproduction steps, and any relevant logs with secrets and personal data removed. Do not access other users' data, disrupt production, or publish proof-of-concept details before a fix is available.

## Response and remediation

The maintainers should acknowledge reports as soon as practical, assess severity and impact, coordinate a fix, and notify affected users when appropriate. Critical issues affecting payments, authentication, personal data, or administrator access should be prioritized immediately.

## Security baseline

- Never commit API keys, payment secrets, database credentials, access tokens, or production environment files.
- Use environment secrets in the hosting platform and rotate any credential that may have been exposed.
- Require server-side authentication and authorization for every private operation.
- Validate input on the server, limit request sizes and rate-limit sensitive endpoints.
- Verify payment webhooks cryptographically and make payment/order processing idempotent.
- Keep dependencies and GitHub Actions updated; run dependency and secret scans in CI.
- Avoid logging passwords, OTPs, session tokens, payment credentials, or unnecessary personal data.
