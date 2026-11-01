# Kejetia Market Online Shopping Mall

**A modern multi-vendor marketplace built for Ghana and designed to scale globally.**

Kejetia Market Online Shopping Mall brings customers, individual sellers, retailers, wholesalers and brands together in one shopping experience.

## Project status

This repository contains the current marketplace application and its deployment notes. Production functionality depends on configured database/payment providers and tested operational workflows. Never use demo payment success as evidence of a real payment.

## Product scope

### Customer marketplace
- Responsive storefront and category navigation
- Product search, filters, sorting and product detail pages
- Product image galleries, variant/stock display, seller profiles and ratings
- Wishlist, shopping cart, checkout, order history and saved addresses
- Promotions, coupons, featured products and recently viewed items
- Customer notifications, support and verified-purchase reviews

### Multi-vendor selling
- Customer-to-seller onboarding and business verification workflows
- Seller storefront branding and contact details
- Product CRUD, variants, bulk import, inventory and price management
- Order fulfilment, shipment tracking, returns and refunds
- Sales reporting, commission statements and settlement history
- Promoted listings and seller plans (configurable)

### Operations and super administration
- Separate role-based permissions for super admins, staff, sellers and buyers
- Vendor/listing approval, reports, moderation and dispute handling
- Orders, refunds, commissions, fees, payouts and promotion management
- Configurable home page, categories, banners, policies and regional settings
- Audit trail for privileged actions, security events and operational reporting

### Company advertising and seasonal campaigns
- Advertiser onboarding and verification requirements, campaign formats, moderation, reporting, pricing safeguards and privacy standards are specified in [Advertising & Kejetia Big Market Festival](docs/ADVERTISING_AND_KEJETIA_BIG_MARKET_FESTIVAL.md).
- Recommended signature shopping event: **Kejetia Big Market Festival** — “Big Deals. Local Pride. One Big Market.”
- The advertising specification is a product/implementation plan, not a claim that self-service advertising is already live.

### Platform fee
- Buyers pay the merchandise subtotal after discounts, shipping fees, delivery fees and applicable taxes. No platform commission is added to the buyer's checkout total.
- Sellers pay a **3.7% commission** on their merchandise proceeds; this commission is deducted from seller proceeds only.
- After provider-verified successful payment, the financial ledger records the seller commission separately from the buyer's payment, along with the gross payment, shipping/delivery amounts and seller net proceeds.

### Payments, logistics and trust
- Payment-provider adapter layer for Paystack/Flutterwave integration
- Signed webhook validation, idempotency and payment reconciliation
- Shipping zones, rates, delivery status and provider integration points
- Refund lifecycle and auditable seller-settlement accounting
- Email/SMS verification, account recovery, session controls and optional MFA
- Privacy, terms, seller agreement, returns policy and consent disclosures

## Multi-device support

The web UI is responsive across mobile phones, tablets and desktops. A PWA manifest and application-shell service worker are included for compatible browsers. Capacitor configuration and mobile delivery instructions provide the starting point for Android/iOS packaging. Native projects still require local Android Studio/Xcode builds, signing keys, physical-device QA and store submission; those releases have not yet been produced.

## Current implementation

- Persistent MongoDB-backed buyer/seller accounts with secure server-side sessions and scrypt password hashing.
- Responsive account, seller centre, persistent cart, order history and checkout screens.
- Seller onboarding plus server-side product creation and inventory listing.
- Inventory-safe order creation with MongoDB transaction semantics and cancellation/inventory restoration.
- Paystack and Flutterwave checkout initialization/verification endpoints.
- Signed payment webhook validation, provider re-verification and idempotent payment-event records.
- Financial ledger records and an administrative finance overview.
- PWA manifest/service worker plus Capacitor configuration for Android/iOS packaging.

Production launch still requires real provider credentials, database deployment, seller verification operations, shipment integrations, device QA, native signing/builds and legal/operational review.

## Proposed stack

- Next.js + TypeScript for storefront, account areas and admin UI
- MongoDB for users, catalogue, carts, orders and marketplace configuration
- Object storage/CDN for product media (do not store large binaries in MongoDB)
- Provider-backed payments, email/SMS delivery and shipping integrations
- GitHub Actions for lint, type-check, tests and production build
- Render deployment with production secrets provisioned through the host dashboard

## Development

Requirements: a current Node.js LTS release and npm.

When the app scaffold is added:

```bash
npm install
cp .env.example .env.local
npm run dev
```

Only place placeholder values in local configuration. Never commit secrets, provider keys, database connection strings, signing keys or real customer information.

## Initial delivery milestones

1. Brand system, responsive shell, navigation, reusable components and mock-free catalogue structure.
2. Authentication and account/profile flows with server-side authorization.
3. Product catalogue, search, seller onboarding and inventory.
4. Cart, checkout and order lifecycle.
5. Real payment webhooks, refunds, shipping and reconciliation.
6. Seller console and protected super-admin operations.
7. Security, accessibility, automated tests, monitoring, backup/restore drills and launch readiness.

## Security expectations

- Enforce permissions on the server for every protected operation; hiding UI controls is not authorization.
- Validate input on the server and escape user-controlled output.
- Rate-limit authentication, OTP, search, uploads and checkout endpoints.
- Store passwords with a modern password hashing function; never store plaintext passwords or OTPs.
- Validate product-image type, size and content; use restricted upload policies.
- Verify payment signatures server-side and make webhook processing idempotent.
- Never trust client-supplied prices, user roles, payment status, commissions or balances.
- Use secure cookies, CSRF protections as applicable, CSP/security headers and least-privilege secrets.
- Maintain audit logs without recording passwords, access tokens or payment credentials.
- Implement privacy/deletion retention policies appropriate to applicable jurisdictions.

## Payment allocation and controlled settlement

- Buyer checkout excludes the platform commission. The buyer pays the merchandise amount after discounts, shipping and delivery fees. **Checkout tax collection is disabled: the tax amount is GHS 0.00 until Kejetia Market Online Shopping Mall has an approved tax-collection policy and a verified implementation/remittance process.** Do not charge or collect an unapproved tax.
- The 3.7% commission is deducted from each seller's merchandise proceeds. Seller net proceeds are recorded separately and remain held until buyer delivery confirmation, the configured timeout fallback, and dispute checks permit release.
- Shipping fees, delivery fees and seller commission are allocated to Kejetia Market Online Shopping Mall's platform share.
- Tax collection and remittance are not active. Do not configure an environment variable or payment setting to enable tax collection before policy approval. If tax collection is approved in the future, implement the approved rate, legal basis, buyer disclosures, dedicated destination and remittance/reconciliation workflow first; keep tax allocations separate from platform revenue.
- The payment ledger records allocations and settlement status. These records alone do not execute external transfers. Before production settlement, configure and verify the appropriate Paystack transfer recipients/subaccounts and reconciliation workflow for the platform and each seller. Any future tax destination must also be verified before approved tax collection is enabled. Until settlement integrations are configured and verified, amounts must be treated as allocated/pending settlement, not as transferred.
- Do not release seller funds before the controlled payout policy is satisfied, and never add commission to the buyer's payable total.

## Legal and launch note

This codebase is not a declaration of legal compliance or production readiness. Before launch, review applicable Ghanaian and target-market laws, consumer protection, privacy/data protection, tax, marketplace seller obligations, payment-provider rules and dispute/returns processes with qualified professionals.

## License

All rights reserved unless a license is added by the project owner.


## Cloudflare R2 product media

Kejetia Market Online Shopping Mall stores seller-uploaded product images in the `kejetia-market-media` R2 bucket. Product image uploads go through the authenticated `POST /api/uploads` endpoint; R2 S3 credentials remain server-side and are never sent to the browser.

Render environment variables:
- `R2_ACCOUNT_ID`: Cloudflare account ID.
- `R2_BUCKET_NAME`: `kejetia-market-media`.
- `R2_ENDPOINT`: `https://<account-id>.r2.cloudflarestorage.com`.
- `R2_PUBLIC_URL`: the bucket's public/custom domain base URL.
- `R2_ACCESS_KEY_ID` and `R2_SECRET_ACCESS_KEY`: secrets from an R2 API token scoped to this bucket with Object Read & Write permissions.

To finish credential setup, open Cloudflare Dashboard → R2 Object Storage → Manage R2 API Tokens and create a token with Object Read & Write limited to `kejetia-market-media`. In Render → `kejetia-market` → Environment, add the access key ID and secret access key as secret environment variables. Never commit those keys to source control or share them in chat. After saving them, allow Render to redeploy and verify an image upload from Seller Centre.

The managed `r2.dev` domain is enabled for initial testing. For production traffic, attach a custom domain to the bucket and update `R2_PUBLIC_URL` accordingly. Upload endpoint accepts JPEG, PNG, WebP, AVIF and GIF images up to 10 MB each; uploads require an approved seller or authorized staff role.
