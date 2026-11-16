# Super Admin Security Surveillance & Response

## Existing telemetry preserved
The surveillance centre continues to use the `security_events` collection for authentication, MFA, rate-limit and other recorded security events. Server-side filters, bounded pagination, severity metrics, masked fingerprints, retention and privileged audit activity remain intact.

## Response controls
- **Record investigation review:** requires an authenticated Super Admin session with recent MFA, a valid event ID from `security_events`, and a non-empty note of at most 300 characters. Reviews are keyed to the actual security-event ID and written to `security_incident_reviews`; the action is recorded in `admin_audit_log`.
- **Emergency session revocation:** requires recent MFA and two explicit UI confirmations, including the exact server-side confirmation value. It invalidates every primary Super Admin session and writes an audit event. The operator must sign in again.

## Safeguards and limitations
- API responses are non-cacheable; request bodies are capped at 4,000 characters and cross-origin POST requests are rejected when an Origin header is present.
- Session tokens, passwords, OTPs, raw IP addresses and request bodies are not exposed.
- Severity labels are telemetry classifications, not proof of compromise. Investigate the underlying evidence before taking additional action.
- These controls do not automatically ban users, block IP addresses, cancel orders, issue refunds or alter payouts.
- Session revocation is disruptive and should be reserved for suspected compromise or other justified incident response.
