# Kejetia Online Mall product roadmap

## Phase 1 — Public marketplace foundation
- [x] Establish product scope and security expectations
- [x] Responsive homepage and category discovery
- [x] Client-side search, sorting and saved-items interactions (starter UI only; direct-contact marketplace with no buyer cart or checkout)
- [x] Replace starter product fixtures with a server-driven catalogue
- [x] Product listing with MongoDB stock state
- [ ] Accessibility, responsive device QA and image handling

## Phase 2 — Identity and seller onboarding
- [x] Buyer sign-up and sign-in foundation with email/phone identifier support
- [x] Email/phone verification and account recovery flows (account deletion remains to be verified)
- [x] Seller onboarding application workflow
- [ ] Business/identity verification operations
- [x] Server-enforced RBAC and role-permission checks
- [x] Audit trail for privileged operations
- [ ] Profile, addresses, privacy and notification preferences

## Phase 3 — Catalogue and orders
- [ ] MongoDB models, validation, indexes and migration/seed strategy
- [ ] Seller product, variant, pricing, image, quantity and inventory management
- [ ] Search/filter pagination and SEO metadata
- [x] Buyer cart routes, cart API and cart-only helpers removed; historical order and financial records preserved
- [x] Historical order state and financial records preserved; no new platform-managed buyer checkout
- [ ] Email/SMS notifications and order history

## Phase 4 — Payments and fulfilment
- [x] Verified Paystack payments for seller subscriptions and paid promotions; no new buyer checkout or order creation for direct marketplace sales
- [x] Signed webhook verification and idempotent payment handling; reconciliation workflow remains a launch-readiness item
- [ ] Cancellations, refunds and dispute lifecycle
- [ ] Shipping zones, fee calculation, tracking and courier adapters
- [x] Seller/platform financial ledger foundation and admin finance overview
- [ ] Payout approval, settlement transfers and reconciliation
- [x] Orders are only marked paid after server-side provider verification

## Phase 5 — Trust, support and growth
- [ ] Verified-purchase reviews and seller ratings
- [ ] Reports, counterfeit/unsafe item policy and moderation queues
- [ ] Coupons, campaigns, featured listings and seller plans
- [ ] Customer support tickets and contact centre
- [ ] Privacy notice, terms, seller agreement, return/refund policy and cookie controls
- [ ] Multicurrency and localization framework

## Phase 6 — Production readiness
- [x] Automated unit and integration tests; end-to-end coverage exists for key purchase/payment flows
- [x] Security controls implemented: rate limiting, CSRF/origin protections, XSS-related safeguards and secure headers (production configuration still requires verification)
- [ ] Upload restrictions, malware/content scanning and storage access policy
- [ ] Secrets configured in hosting dashboard; production environment isolated
- [ ] Logging, alerting, error tracking, backup/restore test and incident runbook
- [ ] Accessibility review and mobile/browser QA
- [ ] Legal review for Ghana and all supported markets
- [ ] Production provider account approval and test/live transaction verification

## Launch gate

Do not promote the platform as a live transactional marketplace until authentication, inventory, order processing, payment reconciliation, refund processes, support and operational monitoring have passed testing.

## Cross-platform delivery

- [x] Responsive web UI for phones, tablets and desktops
- [x] PWA manifest and service worker
- [x] Capacitor Android/iOS application configuration and build scripts
- [ ] Generate and commit native Android/iOS projects
- [ ] Device QA, signing, store metadata and production release builds

