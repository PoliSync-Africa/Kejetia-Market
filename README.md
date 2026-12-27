# Kejetia Online Mall

**A Ghana-focused open marketplace connecting buyers directly with independent sellers, retailers, wholesalers and businesses.**

Kejetia Online Mall helps customers discover products and contact vendors. Buyers and vendors negotiate the final terms and complete payment, collection or delivery directly with each other. Ordinary marketplace purchases do not use Kejetia buyer checkout; the Platform does not collect purchase funds, take a per-sale commission, or guarantee a direct transaction. Vendors can present their shops and manage listings. Businesses may apply to promote eligible products, services and campaigns.

## For buyers

- Browse products across categories and search for items.
- View seller information, product descriptions, prices, availability and promotions.
- Save products, open product details, and contact sellers directly to agree on the sale.
- Negotiate final price, payment method, delivery or collection, and after-sales terms with the seller.
- Use available historical order or tracking features only for the records and updates they actually provide.

Before paying, verify the seller and product details, confirm availability and condition, agree the total price and delivery/collection terms, and keep your own receipts and communications. Pay the seller directly and verify receipt through your own bank or mobile-money provider. Kejetia does not collect, verify, hold or reverse these purchase payments. Never share a PIN, password, card security code or one-time code with a seller.

## For sellers

- Apply to open a seller shop and complete the required verification.
- Create and maintain product listings, prices and stock.
- Respond to buyer enquiries and negotiate the sale directly, including final price, payment, delivery/collection, cancellation, returns and warranty terms.
- Receive buyer payments directly and keep accurate transaction records; Kejetia does not pay out direct-sale proceeds.
- Resolve direct-sale complaints and provide any refund, repair, replacement or other remedy required by the agreement and applicable law.

Sellers must list goods they are authorised to sell, describe products accurately, honour the terms they agree with buyers, protect buyer information and cooperate with legitimate platform-policy, safety or fraud reviews.

## For businesses and advertisers

Eligible businesses may apply for company advertising access. Campaigns are subject to identity checks, content review, availability, payment confirmation and the published advertising terms. Paying for a campaign does not guarantee approval, impressions, clicks, sales or a particular commercial result.

## Marketplace fees and payments

- Vendor access is subscription-based: GH₵85 monthly or GH₵960 yearly, with an introductory GH₵40 per month for the first three paid months (each month paid separately), paid through server-verified Paystack payment callbacks. Newly approved vendors receive a 30-day trial starting when their first listing is approved; existing vendors receive a one-time 30-day transition period. Seven-day advance renewal reminders apply to trials and paid subscriptions. Access ends at expiry with no grace period; the shop and listings remain hidden until verified renewal. No per-sale platform commission applies to new sales. Historical orders and financial records are preserved.
- Any discounts shown on a listing are subject to the seller's confirmation and the terms agreed directly with the seller.
- Buyers and sellers agree directly on delivery or collection arrangements and any related charges.
- Any additional seller fee or paid service must be disclosed before the seller commits to it.
- Paystack processes supported platform payments such as seller subscriptions and paid promotions. Buyers and sellers independently arrange payment for new marketplace purchases; provider terms, fees, eligibility checks, transaction limits and service availability may apply to platform payments.
- Payment-provider settlement to the marketplace is separate from seller payouts. Seller proceeds are subject to the published controlled-payout rules, delivery confirmation, any applicable delivery-confirmation fallback, and dispute or refund checks. Any marketplace collection or seller-transfer arrangement is offered only where approved by the relevant provider and permitted by applicable law.
- No payment or seller payout should be described as completed until the relevant provider confirms it.

Never share a password, mobile-money PIN, card security code or one-time payment authorisation code with a seller, delivery person or support representative. Verify the seller and payment details independently before sending money; Kejetia cannot verify or reverse direct payments.

## Direct-sale cancellations, returns and refunds

For ordinary marketplace purchases, the buyer and vendor negotiate and transact directly. Contact the vendor to discuss cancellation, return, repair, replacement or refund under the terms agreed and applicable law. Kejetia does not collect the purchase price and does not operate a platform-managed refund or chargeback process for these sales. There is no platform-imposed 48-hour cutoff that removes mandatory legal rights. Kejetia may review reports, moderate listings or accounts, and assist with communication where practicable, but does not guarantee recovery of money paid directly to a vendor.

Refunds of fees paid to Kejetia for vendor subscriptions, promotions or advertising are separate platform-service transactions and follow the applicable disclosed service terms and payment-provider process. Historical transactions actually processed through a legacy platform checkout remain subject to their transaction-specific terms.

## Privacy, safety and support

Kejetia Online Mall uses personal information to operate accounts, process orders, coordinate delivery, provide support, protect users and meet legal obligations. Sellers may use buyer information only for legitimate order fulfilment, after-sales support and other lawful purposes. We do not sell personal information as a business model.

Users must not list illegal, counterfeit, stolen, unsafe or misleading goods; manipulate reviews or transactions; misuse personal information; or attempt to evade platform safeguards.

For help, visit the Help Centre or contact **support@kejetiaonlinemall.com**. Do not include passwords, PINs, one-time codes or full payment-card details in support requests.

## Public policies

The Legal Centre consolidates public policy documents into four concise pages:

- [Terms of Use & Marketplace Rules](/terms)
- [Privacy & Cookie Policy](/privacy)
- [Vendor Terms & Listing Standards](/seller-policies)
- [Business Advertising & Promotions Terms](/advertiser-legal)

[Cookie Preferences](/cookies) remains available as a separate control page, and the [Help Centre](/help) provides support guidance. Legacy policy routes remain available for compatibility where referenced by existing workflows.

**Policy reference date: 16 December 2026.** The published policies are intended to be read together and remain subject to applicable law. These descriptions reflect Kejetia’s direct buyer-to-seller marketplace model. Payment-provider rules may change; the terms presented by the relevant provider also apply to platform-service payments.

---

**Kejetia Online Mall**  
[kejetiaonlinemall.com](https://kejetiaonlinemall.com)

## AI-assisted Ghana Card text verification

Ghana Card verification is optional during vendor signup. Vendors can submit the card front/back and passport-size photo for private review during registration, or return to the Vendor Centre later to request identity verification. When the vendor chooses to verify, the existing server-side Google Gemini integration (`GEMINI_API_KEY`) reads the printed name and date of birth from the Ghana Card front and compares those fields with the applicant's entries. This reuses the same Gemini API key already used by marketplace AI search. The model reuses `GEMINI_IMAGE_MODEL` or `GEMINI_ASSISTANT_MODEL` when configured, with `GHANA_CARD_AI_MODEL` available as an optional dedicated override and the project's supported fallback otherwise.

The applicant must explicitly consent to this processing. The card image is sent to Gemini for text extraction only. The match result, provider/model label, verification timestamp, a keyed applicant-details fingerprint (using `GHANA_CARD_BINDING_SECRET`, then `AUTH_SECRET`, then the existing `GEMINI_API_KEY`), and a reference to the exact stored card-front object are stored with the seller profile; extracted document text is not separately persisted. The fingerprint invalidates stale results if the account, submitted name/date of birth, or card upload changes. This check is not a Ghana Card authenticity check, NIA validation, liveness test or proof of physical identity.

Verification fails closed: an unreadable image is not accepted, and the applicant must upload a clear, uncropped, well-lit image of the full card front. Name or date-of-birth mismatches explain which registration field to correct and then ask the applicant to re-upload/resubmit. If Gemini is temporarily unavailable or its quota is exhausted, the card is not accepted; the user is asked to try again later and contact Kejetia Online Mall Support if the issue persists. Form details are retained in the current page so the user can correct and retry without intentionally restarting from scratch.

## Controlled seller shop-name index migration

Seller signup and onboarding now **fail closed** unless the unique normalized shop-name index is already installed. They no longer backfill profiles or create the index during a customer request.

Run the migration first in a safe environment with that environment's `MONGODB_URI` configured:

```sh
npm run seller:store-name:migrate
```

This is read-only by default. It reports legacy normalized-name collisions, blank names, missing source names, and whether the expected unique index exists. Resolve any reported data issues using an approved cleanup process, then repeat the dry run until it reports no collisions or invalid records.

To apply to staging, explicitly identify and confirm the exact database name:

```sh
npm run seller:store-name:migrate -- --apply --target staging --confirm-database YOUR_STAGING_DATABASE_NAME
```

Do not apply to production without separate explicit approval and a verified dry-run report. Production apply requires `--target production`, `--allow-production`, `SELLER_STORE_NAME_MIGRATION_ALLOW_PRODUCTION=true`, and `--confirm-database` matching the connected database name. The production database is pinned to `SELLER_STORE_NAME_MIGRATION_PRODUCTION_DATABASE` (defaults to `KejetiaMarket`), and the script rejects that database when labelled as staging. Staging database names must contain `stage`, `staging`, or `test`, unless an exact comma-separated list is explicitly supplied in `SELLER_STORE_NAME_MIGRATION_STAGING_DATABASES`. The migration script is not run automatically by CI or application startup.

**Safe rollout order:** (1) deploy the fail-closed application code to staging, (2) pause seller signup/onboarding while migrating, (3) run the read-only dry run and resolve reported collisions, (4) apply the migration to the explicitly confirmed staging database, (5) verify the unique index and completion marker, then (6) resume seller applications and test the end-to-end flow. For production, perform an equivalent approved maintenance window only after explicit approval: pause seller registration, confirm the exact database, review a clean dry-run report, apply the migration, verify the unique index and completion marker, and only then resume registration. Do not run a production migration or deploy production without separate approval. If the index and marker are absent, the application returns a service-unavailable message rather than accepting a potentially duplicate shop name.
