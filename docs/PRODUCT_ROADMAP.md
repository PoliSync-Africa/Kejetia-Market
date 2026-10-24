# Kejetia Market product roadmap

## Phase 1 — Public marketplace foundation
- [x] Establish product scope and security expectations
- [x] Responsive homepage and category discovery
- [x] Client-side search, sorting, wishlist and add-to-bag interactions (starter UI only)
- [ ] Replace starter product fixtures with a server-driven catalogue
- [ ] Product listing and detail pages with real stock state
- [ ] Accessibility, responsive device QA and image handling

## Phase 2 — Identity and seller onboarding
- [ ] Buyer sign-up, sign-in, email/phone verification, recovery and account deletion
- [ ] Seller onboarding with business/identity verification workflow
- [ ] Server-enforced RBAC for buyers, sellers, support staff, admins and super admins
- [ ] Audit trail for privileged operations
- [ ] Profile, addresses, privacy and notification preferences

## Phase 3 — Catalogue and orders
- [ ] MongoDB models, validation, indexes and migration/seed strategy
- [ ] Seller product, variant, pricing, image, quantity and inventory management
- [ ] Search/filter pagination and SEO metadata
- [ ] Cart persistence and server-side price/stock revalidation
- [ ] Order state machine and transactional stock reservation
- [ ] Email/SMS notifications and order history

## Phase 4 — Payments and fulfilment
- [ ] Provider-backed checkout for Paystack and/or Flutterwave
- [ ] Signed webhook verification, idempotency keys and reconciliation
- [ ] Cancellations, refunds and dispute lifecycle
- [ ] Shipping zones, fee calculation, tracking and courier adapters
- [ ] Seller commission ledger, payout approval and settlement records
- [ ] Never mark an order paid from a client callback alone

## Phase 5 — Trust, support and growth
- [ ] Verified-purchase reviews and seller ratings
- [ ] Reports, counterfeit/unsafe item policy and moderation queues
- [ ] Coupons, campaigns, featured listings and seller plans
- [ ] Customer support tickets and contact centre
- [ ] Privacy notice, terms, seller agreement, return/refund policy and cookie controls
- [ ] Multicurrency and localization framework

## Phase 6 — Production readiness
- [ ] Automated unit, integration and end-to-end tests
- [ ] Security review, rate limiting, CSRF/XSS protection and secure headers
- [ ] Upload restrictions, malware/content scanning and storage access policy
- [ ] Secrets configured in hosting dashboard; production environment isolated
- [ ] Logging, alerting, error tracking, backup/restore test and incident runbook
- [ ] Accessibility review and mobile/browser QA
- [ ] Legal review for Ghana and all supported markets
- [ ] Production provider account approval and test/live transaction verification

## Launch gate

Do not promote the platform as a live transactional marketplace until authentication, inventory, order processing, payment reconciliation, refund processes, support and operational monitoring have passed testing.
