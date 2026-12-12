# Kejetia Market Role Hierarchy and Super Admin Security Policy

**Status:** Governance and implementation requirements  
**Applies to:** Kejetia Market web, mobile, APIs, administration tools, background jobs, and connected services  
**Policy owner:** Kejetia Market platform ownership  
**Review:** Reassess whenever roles, permissions, financial workflows, or authentication mechanisms change.

This document defines the required authority boundaries for Kejetia Market. A policy statement is not proof that a feature is implemented; implementation status must be verified in code and tested before it is represented as operational.

## 1. Role hierarchy

The normal user account roles are:

1. **Staff** — limited operational access through explicitly assigned permissions.
2. **Seller** — access to the seller's own approved marketplace operations.
3. **Buyer** — customer shopping and personal account operations.

**Super Admin is not a normal user role.** It is a separate platform identity with its own account collection, authentication endpoints, session collection and cookie. It must never be represented by `users.role = "super_admin"`.

No role may grant itself a higher role or broader permissions. Unknown, invalid, legacy, or missing roles must be denied privileged access by default. Standard account types must be limited to `buyer`, `seller`, and `staff` at the type, registration, sign-in, session, and authorization layers. The `super_admin` string is reserved for rejecting legacy user records and must never be a valid `UserRole`, public registration option, or normal sign-in selector. Legacy records found in `users` with a privileged role must remain denied and be reviewed separately; do not automatically promote or destructively delete them during deployment.

## 2. Super Admin authority

Subject to applicable law, internal controls, and audit requirements, Super Admin is responsible for:

- Creating, suspending, restoring, and managing staff accounts.
- Assigning and revoking approved staff permissions.
- Reviewing role changes and legacy administrator accounts.
- Governing platform-wide marketplace settings, categories, policies, listings, promotions, and enforcement.
- Overseeing platform fees, financial reporting, payment reconciliation, refunds, and payout controls.
- Reviewing security events and audit trails, revoking sessions, and coordinating incident response.
- Managing approved operational settings and compliance processes.
- Initiating secure account recovery and continuity procedures.

These are intended policy privileges. Each action must be implemented in backend authorization and independently tested before being treated as available.

## 3. Staff restrictions

- Staff accounts must be deliberately created or authorized by the separate Super Admin identity.
- Staff receive only the minimum permissions necessary for assigned duties.
- Staff must not create other staff accounts, grant roles, alter their own permissions, or promote themselves.
- Staff must not access platform-wide financial information, payment credentials, payout execution, fee configuration, or unrestricted buyer/seller records unless a separate, explicitly approved permission and control is implemented.
- Super Admin must be able to revoke permissions and suspend staff access.
- Suspension, role reassignment, and other security-sensitive changes must revoke affected active sessions.

The current implemented staff permission list includes `advertising:review`. Do not assume other staff permissions exist until added and tested. Super Admin authorization is checked only through the separate identity and session system, never through a normal user role.

## 4. Buyer and Seller boundaries

### Buyer
A buyer may access their own profile, saved items, historical orders where available, reviews, and other customer features permitted by the product. New marketplace purchases are arranged directly with sellers; no active buyer cart checkout is provided. A buyer must not access staff tools, another customer's private information, seller administration, or platform configuration.

### Seller
A seller may manage only their own permitted seller profile, products, inventory, orders, and related seller services. Seller privileges must require the appropriate seller status. Sellers must not modify other sellers' accounts or records, approve their own verification, or access platform-wide financial controls.

### Legacy administrator accounts
A legacy `admin` role is not equivalent to Super Admin. It must not be automatically elevated. Access must remain restricted until Super Admin explicitly reviews the account and reassigns it to a narrowly permissioned staff role or otherwise resolves it.

## 5. Mandatory security controls

1. **Server-side authorization:** Every privileged API, server action, and background task must independently verify the current authenticated role and required permission. Hiding UI controls is not an access control.
2. **Deny by default:** Invalid roles and unknown permissions receive no privileged access.
3. **No self-promotion:** Profile updates, public registration, request payloads, and client-side state must never permit role escalation.
4. **Protected Super Admin:** Ordinary staff cannot suspend, delete, demote, or impersonate Super Admin.
5. **Strong authentication:** Require multi-factor authentication for Super Admin, secure recovery, rate-limited login, and reauthentication for high-risk operations. The shared account-lockout policy locks sign-in after five failed password/MFA checks in a 15-minute failure window: 15 minutes on the first lockout, 30 minutes on the next, and 60 minutes thereafter. Successful authentication clears the failure history; lockout records expire after 90 days. Standard users are keyed by immutable account ID so email and phone sign-in share the same lockout. Network rate limits remain in force. Lockout responses use HTTP 423 with `Retry-After`; authentication errors must not reveal whether an account exists. Treat the lockout feature as implemented only after CI and controlled tests pass.
6. **Session revocation:** Role changes, account suspension, and security-sensitive changes must invalidate affected sessions.
7. **Auditing and change justification:** Every privileged mutation must create an audit event in the same database transaction as the mutation; if the audit write fails, the mutation must roll back. Record the actor ID and type, action, target ID and type, timestamp, a meaningful reason supplied by the authorized operator, and relevant before-and-after state. For staff creation, record the initial role, permissions, and suspension state. For permission changes, suspensions, restorations, and legacy-role reassignment, capture the prior and resulting role, permissions, and suspension state. Validate and length-limit reasons server-side; do not accept blank or trivial reasons for sensitive staff actions. Never log passwords, MFA/OTP codes, session tokens, secrets, or unnecessary personal data. Restrict audit-log alteration and access, and test both successful writes and rollback when audit persistence fails.
8. **Financial separation:** Access to financial reporting must be separated from executing refunds, changing fees, and releasing payouts where feasible. Use approval and reconciliation controls for high-risk financial actions.
9. **Data minimization:** Staff views must expose only the data necessary for their assigned tasks.
10. **Rate limiting and abuse resistance:** Authentication and sensitive administrative endpoints must apply suitable limits and return safe errors.
11. **Account lifecycle:** Deactivation, suspension, deletion requests, session revocation, and recovery must have explicit rules and auditability.
12. **Emergency recovery:** Maintain a documented, restricted process to recover Super Admin access. Never expose an unauthenticated public endpoint that lets a caller claim the Super Admin role.

## 6. First Super Admin bootstrap

Initial provisioning must be performed only through the restricted server-shell script. Browser-based bootstrap API routes and forms are not permitted.

1. Confirm that the operator has authorized access to the intended Render service and database. Staging provisioning must use the isolated `kejetia_mfa_staging` database only.
2. For staging, set `MFA_STAGING_MONGODB_URI` and `SUPER_ADMIN_BOOTSTRAP_DATABASE_NAME=kejetia_mfa_staging`. For a production provisioning window, use the explicit `SUPER_ADMIN_BOOTSTRAP_MONGODB_URI`, set `SUPER_ADMIN_BOOTSTRAP_DATABASE_NAME` to the exact database named in that URI, and set `SUPER_ADMIN_BOOTSTRAP_ALLOW_PRODUCTION=true` only after independently verifying the target. The script never falls back to `MONGODB_URI`.
3. Configure `SUPER_ADMIN_MFA_ENCRYPTION_KEY` and a one-time `SUPER_ADMIN_BOOTSTRAP_SECRET` in the intended server environment. Never commit or share either value.
4. Open the authorized service's restricted Render Shell and run `npm run super-admin:bootstrap`.
5. Enter the bootstrap authorization key and new Super Admin password only in the script's hidden terminal prompts. They must not be sent to the browser, included in command-line arguments, or written to logs.
6. The script validates the selected explicit database target, verifies the authorization key in constant time, hashes the password with the same scrypt format used by application authentication, and creates the separate identity plus audit event inside a MongoDB transaction.
7. The script must refuse to create an account if any Super Admin account already exists. It must not create a full Super Admin session.
8. Sign in through the normal Super Admin login page and complete TOTP enrollment before dashboard access.
9. Remove `SUPER_ADMIN_BOOTSTRAP_SECRET` and disable the explicit production bootstrap flag after successful provisioning. Keep the MFA encryption key securely backed up.

Do not use a browser form, URL token, query parameter, client-side header, or public API endpoint to transport the bootstrap secret. Do not delete existing accounts as part of bootstrap. Any separate deletion requires a reviewed scope, dependency/retention assessment, and explicit approval.

## 7. Account deletion and records retention

Deleting a user account must not automatically erase orders, payment/reconciliation records, seller settlement history, disputes, legally required records, or security audit trails. Apply the platform's approved retention schedule and relevant legal requirements. Prefer disabling or anonymizing an account where appropriate and lawful. Before irreversible deletion, assess foreign-key/reference relationships, ownership of listings, active orders, outstanding payouts, sessions, and recovery options.

## 8. Required verification before declaring compliance

Security verification must include automated tests and, where authorized, controlled live tests for:

- Unauthenticated requests to privileged endpoints.
- Buyer and seller attempts to access Super Admin functions.
- Staff attempts to grant roles or access unassigned permissions.
- Legacy administrator access denial and explicit reassignment.
- Session invalidation after suspension or role changes.
- Super Admin account bootstrap being one-time and unavailable after successful use.
- Login rate limiting and safe error handling.
- Audit logging for privileged actions.
- Financial endpoint permissions and separation of duties.

Report precisely which checks were run and their results. Source review or a successful build alone does not establish production security.

## 9. Current implementation notes

The normal user role values are `buyer`, `seller`, and `staff`; the application `UserRole` type excludes `super_admin`, and standard sign-in rejects role selectors. Public registration offers Buyer and Seller choices; seller registration must create the account and pending seller profile together, while seller capabilities remain locked until Super Admin approval. The staff-management API requires a separate Super Admin session, and the currently implemented staff permission is `advertising:review`. Super Admin authentication uses a separate account collection and session cookie and must never rely on a normal user role. Its first account is created only through the restricted one-time bootstrap process.

The Super Admin MFA implementation uses a six-digit TOTP authenticator code (30-second time step with a one-step clock-drift allowance) and ten single-use recovery codes. TOTP secrets are encrypted at rest using AES-256-GCM. Recovery codes are stored only as SHA-256 hashes. A short-lived, HTTP-only setup cookie is scoped to the MFA API path; it does not authorize access to the Super Admin dashboard. A full Super Admin session is created only after successful MFA enrollment or successful verification at sign-in. Existing Super Admin sessions are not accepted unless the account has MFA enabled.

### Standard account authenticator MFA

Standard marketplace accounts (buyer, seller, and staff) can enable authenticator-based MFA from Workspace menu → Account authenticator MFA. Enrollment requires the current account password, a six-digit TOTP confirmation, and saving ten single-use recovery codes. Password sign-in and linked Google sign-in must stop after the first factor and issue only a five-minute, HTTP-only MFA challenge until the second factor is verified.

Standard-account TOTP secrets are encrypted with AES-256-GCM using a dedicated ACCOUNT_MFA_ENCRYPTION_KEY (base64-encoded 32-byte random value), with account-ID-bound authenticated data. Do not reuse SUPER_ADMIN_MFA_ENCRYPTION_KEY. Recovery codes are stored only as SHA-256 hashes and removed atomically on use. TOTP counters are monotonic to block replay; login challenges expire, permit at most five failed code submissions, and are rate-limited by account/challenge and trusted IP. Enabling or disabling MFA signs out existing sessions. getCurrentUser rejects sessions issued without MFA verification after the account has enrolled.

Before enabling this for production users, configure ACCOUNT_MFA_ENCRYPTION_KEY as a Render secret on the production service and any intended preview/staging service. Generate a distinct key in a trusted terminal with `openssl rand -base64 32`; store it only in the service's secret environment configuration, never in source control, logs, browser code, or chat. Keep a protected backup. Losing the key prevents enrolled users from verifying their authenticator. Key rotation requires a controlled decrypt-and-re-encrypt migration and must not be done by replacing the variable alone.

Do not merge/deploy this feature until CI is green and the production or isolated staging environment has the dedicated key configured. After deployment, verify enrollment, TOTP sign-in, recovery-code single-use, disablement, session invalidation, and Google MFA with a real authenticator app against a non-production account first.

### Required server configuration

Set `SUPER_ADMIN_MFA_ENCRYPTION_KEY` in the production server environment before deploying this MFA implementation. It must be a base64-encoded 32-byte random key. Generate a value in a trusted terminal with:

```bash
openssl rand -base64 32
```

Store the result only in the server's secret environment configuration (for example, Render), never in source control, browser code, logs, or chat. Keep a protected backup. Losing or changing this key without first re-encrypting the stored TOTP secret will prevent Super Admin MFA verification. Key rotation must use a controlled decrypt-and-re-encrypt procedure.

Known follow-up hardening items include a documented Super Admin account recovery ceremony, review of a controlled initial-password-change workflow if required by the chosen onboarding model, and end-to-end enrollment/sign-in testing with a real TOTP app. The old browser-based bootstrap API has been removed; initial provisioning is performed through the restricted Render Shell script. Do not represent MFA as production-verified until the CI checks and controlled enrollment/sign-in tests have passed.

---

**Change control:** This document defines policy and required controls. It does not authorize production data deletion, environment-variable changes, database mutations, or deployment configuration changes by itself.
