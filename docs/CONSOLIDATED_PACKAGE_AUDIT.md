# Kejetia Online Mall — Consolidated Package Audit

**Target branch:** `feat/consolidated-marketplace-birthday-billing-20261218`  
**Base:** `main` at `5c94aa37452cb86c0b00bc6bf2d6bda93a68fc74`  
**Release state:** Development only. Do not merge or deploy without explicit approval.

## Confirmed in the existing base

- Server-side vendor subscription pricing is GH₵40 per month for the first three paid monthly periods, GH₵85 per month afterward, and GH₵960 per year. Legacy pending checkout tiers are retained for verification compatibility.
- The 30-day trial starts when the first listing is approved.
- Paystack webhook signature validation, server-to-server transaction verification, reference/amount/currency matching, unresolved-checkout protection, and manual-review paths are present.
- The public marketplace uses direct buyer–vendor contact and does not expose the ordinary buyer cart/checkout/payment-initialization flow. Historical financial records remain for reconciliation.
- Vendor listing approval, subscription expiry handling, advertiser signup, and promotion/payment review paths already exist and must be preserved during further work.
- The footer already includes MTN Mobile Money, Visa, and Mastercard marks.

## Implemented on this branch

- Added an authenticated birthday-wishes cron endpoint and daily 08:00 UTC/Ghana-time workflow. It creates an in-app notification and attempts Arkesel SMS, uses a per-account/per-year outbox key, handles 29 February birthdays, and excludes disabled/deleted/deletion-pending accounts.
- Added a shared idempotent notification/outbox service for Paystack-confirmed vendor subscription payments, called by both the webhook and signed-in verification flow.
- Consolidated duplicate homepage category UI into one responsive horizontal carousel, removed the redundant static category grid and arrow controls, and added pointer-drag behavior for desktop.
- Added Telecel Cash and AT Money vector wordmarks and applied the requested corporate colors.
- Added automated regression tests for birthday-date rules, cron authentication/scheduling, billing notification integration, and the category carousel.

## Billing auto-renewal work in progress

- Added `src/lib/vendor-card-authorization.mjs` for AES-256-GCM encryption with vendor-account-bound authenticated data and `src/lib/vendor-card-auto-renewal.mjs` to stage a reusable authorization only when explicit consent was recorded and Paystack reports a reusable card authorization. The checkout UI now explains the optional opt-in, the server stores consent/version/time with the pending payment, and both signed-in verification and the signed webhook can stage the encrypted authorization as `pending_activation`. It is **not chargeable and does not enable auto-renewal**. Seven focused tests for the encryption helper and consent-gated staging passed in an isolated local Node test harness. This is not a full repository test run; GitHub Actions, TypeScript typecheck, lint, and production build remain unverified. Deployment will require `VENDOR_CARD_AUTH_ENCRYPTION_KEY` as a base64-encoded 32-byte secret.

## Remaining blockers before release

1. **Card auto-renewal is not implemented end-to-end.** Consent capture and encrypted pending authorization staging are implemented, but there is no renewal worker, active/disabled enrollment lifecycle, cancellation endpoint, reconciliation for ambiguous charge outcomes, or tested insufficient-funds handling. Do not enable automatic charges until these are implemented and verified.
2. Full regression testing, TypeScript typecheck, lint, and production build have not been verified for this branch. The GitHub connector is not reporting workflow runs for these commits, and a local checkout was unavailable in this environment.
3. Finish the full cross-flow audit of vendor stock/price editing, call/WhatsApp/messaging contact paths, advertiser-account linking, campaign approval/payment flows, and all affected Super Admin controls before declaring the consolidated package complete.

## Safety constraints

- Never trust client-submitted prices or payment success state.
- Never change subscription or listing access based solely on a browser callback.
- Do not remove pending-payment locks, Paystack signature verification, amount/currency/reference checks, or manual-review reconciliation.
- Notification delivery failures must not reverse a verified payment.
- Do not merge or deploy this branch without the user's explicit approval.
