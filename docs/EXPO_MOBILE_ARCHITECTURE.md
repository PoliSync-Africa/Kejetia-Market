# Kejetia Market Expo mobile architecture

## Decision

Build a separate React Native + Expo app in `mobile/` while retaining the existing Next.js website and backend. The mobile app must consume the hosted backend over HTTPS; it must not attempt to bundle Next.js API routes or connect directly to MongoDB.

## Existing architecture facts

- The repository currently has a Next.js web app and Capacitor dependencies/configuration.
- Authentication in `src/lib/auth.ts` is based on an HttpOnly `kejetia_session` cookie backed by a hashed token in the `sessions` collection.
- `src/middleware.ts` requires a server-held origin verification secret for production requests that do not qualify for a narrow staging/cron exception. That secret must never be embedded in a mobile binary.
- Paystack and Flutterwave verification endpoints already exist on the server. Mobile checkout must reuse server-side verification rather than trusting client callbacks.
- Super Admin authentication is deliberately separate from ordinary marketplace-user authentication. This separation must remain intact.

## Target shape

1. Expo client (`mobile/`) for Android and iOS.
2. HTTPS API access through an explicitly supported server-side route.
3. Existing Next.js backend for account, product, inventory, cart, order and payment business rules.
4. Existing MongoDB and payment-provider integrations, accessed only by the server.

## Required before native sign-in

1. Define a dedicated native-session contract: issue a high-entropy revocable token only after existing server-side authentication checks; store only a token hash server-side; enforce expiry, revocation, account suspension/deletion, and least privilege on every request.
2. Store the returned credential in OS-protected secure storage; never store passwords or server secrets in the app.
3. Decide how mobile requests securely traverse production origin protection without a shared secret in the client. Prefer a narrowly scoped server-side mobile API/auth gateway or equivalent verified architecture; do not weaken the global middleware or broadly bypass origin checks.
4. Add tests for token issuance, expiry, revocation, invalid credentials, disabled/suspended accounts, buyer/seller/staff role boundaries, and cross-origin/origin-protection behavior.
5. Keep Super Admin identity and session handling separate. Do not add privileged account creation or role escalation to public mobile flows.

## Implementation milestones

1. **Foundation (current):** add the Expo app workspace and architecture/security documentation without changing the existing web app runtime behavior.
2. **Auth/API contract:** design and test the native session and protected API path before adding sign-in screens.
3. **Buyer MVP:** product listing/detail, search, cart, checkout handoff, server-verified payment result and order history.
4. **Seller workflows:** only after seller approval, permissions, product publishing and inventory rules are covered by server-side tests.
5. **Hardening:** automated tests, dependency checks, Android/iOS device testing, deep links, accessibility, crash reporting and privacy review.
6. **Release:** signed builds and store submissions only after separate explicit approval.

## Scope and release gates

- Do not merge this branch to `main` without explicit approval.
- Do not deploy or alter production services, environment variables, database contents or payment settings as part of this work.
- Do not claim a build, typecheck, device test or security test passed unless it has actually been run and its result recorded.
- The first scaffold is not production-ready and does not yet authenticate or transact.
