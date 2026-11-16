# Anti-Hacker Security Surveillance Centre

## Location and access

Super Admin dashboard → **Anti-Hacker Security Surveillance** (`/super-admin/security-surveillance`). The data API requires an authenticated Super Admin session with recent MFA and sends `Cache-Control: no-store`.

## Current event sources

The tracker records:
- standard sign-in failures and successful sign-ins;
- standard sign-in rate-limit events and account lockouts;
- Super Admin password failures, MFA failures, successful sign-ins, network throttling and account lockouts;
- recent privileged actions from the existing `admin_audit_log`.

The centre displays up to 500 security events from the last 30 days and up to 100 recent privileged audit records. It supports severity filtering and searching event types, routes, references and safe details. It is a first defensive monitoring layer, not a complete network intrusion detection system. It does not currently inspect every API route, packet, browser, device or external network. Extend coverage only by instrumenting specific server-side security boundaries and validated provider telemetry.

## Privacy and retention

- IP addresses and account identifiers are converted to keyed HMAC fingerprints; raw IPs, email addresses and phone numbers are not stored in these security event records.
- The HMAC key uses `SECURITY_EVENT_HASH_SECRET` when configured, otherwise the server's `MONGODB_URI` secret. Configure a dedicated high-entropy `SECURITY_EVENT_HASH_SECRET` in the hosting environment for stable, purpose-specific pseudonymous references. Never commit it.
- Do not log passwords, OTP/MFA codes, session cookies, tokens, request bodies or secrets.
- The `security_events` collection receives a MongoDB TTL index to expire records after 90 days. MongoDB TTL deletion is asynchronous.
- The page shows only short fingerprint prefixes. They are investigative references, not identities or proof of wrongdoing.

## Response model and limits

The initial implementation is read-only. Alerts do not automatically ban users, revoke sessions, block IPs, change orders, or modify payouts. Use existing account lockout/rate-limit controls and inspect evidence before taking action. Telemetry writes are best-effort so a logging problem does not block sign-in; monitor database/index health separately because a telemetry outage can reduce visibility.

Recommended next steps: add a persistent case workflow with assignment and append-only decisions, instrument additional high-risk APIs and sensitive permission changes, add alert delivery to a chosen operational channel, and test event generation and TTL behavior in a controlled environment.
