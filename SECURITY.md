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
