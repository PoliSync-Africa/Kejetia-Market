# Kejetia Market Advertising & Signature Campaigns

## Goal
Create a self-serve advertising programme for businesses, national brands, service providers and approved marketplace sellers. Advertising must be clearly labelled, measurable, controllable by the advertiser, and subject to moderation. This document is a product specification; features are not considered live merely because they are specified here.

## 1. Who can advertise
- Registered Kejetia Market sellers and verified businesses.
- Manufacturers, wholesalers, retailers, importers, distributors and consumer brands.
- Approved services relevant to shoppers and merchants (for example, delivery, finance, telecoms, travel and professional services).
- Event organisers and public-interest campaigns, subject to additional review.
- Agencies managing campaigns for a named client, with documented authorisation.

No advertiser gets automatic approval just by paying. Kejetia Market may decline or pause ads that are illegal, misleading, unsafe, discriminatory, counterfeit-related, impersonating another brand, or inconsistent with platform policies.

## 2. Advertiser onboarding requirements
Required at application:
1. Legal business/organisation name and public-facing brand name.
2. Contact person's name, business email and phone number; verify at least one contact channel.
3. Country, operating address and website or public business profile where available.
4. Business registration/tax details where legally required or proportionate to risk; Ghanaian applicants can provide applicable registration details.
5. Advertiser category, campaign objective and intended destination URL/app/product/store.
6. Proof that the applicant owns or is authorised to advertise the brand, product and creative assets.
7. Billing contact, billing country/currency, invoices/receipts requirements and an accepted payment method.
8. Agreement to Advertising Policy, platform terms, privacy notice, campaign measurement terms and refund/cancellation rules.
9. Additional regulated-category licences and disclaimers if the campaign is in a regulated industry.
10. Agency authorisation where an agency buys media on behalf of a client.

Do not collect identity documents or sensitive business records unless necessary. Define purpose, access, retention and deletion periods before collecting them.

## 3. Advertiser portal
- Business profile, business verification status and team/agency seat permissions.
- Create, save draft, submit, edit and duplicate campaigns.
- Campaign objective: reach/awareness, product discovery, store visits, traffic, lead generation or sales (only enable conversion optimisation when valid tracking exists).
- Placements preview for desktop, tablet and mobile.
- Upload creative, preview crops, mobile-safe zones and landing-page validation.
- Audience selection by broad country/region, language, category/context and device where lawful; avoid sensitive personal-data targeting.
- Campaign dates, delivery schedule, budget cap, bid/price model, estimated reach and confirmation screen.
- Billing, invoices, receipts, refunds/credits, campaign status and payment history.
- Live reporting with spend, impressions, reach (where deduplicated measurement is available), clicks, CTR, conversions (only if properly instrumented), cost per result and downloadable CSV.
- Notifications for approval, rejection, delivery start/end, low budget, billing failure and policy actions.
- Support ticket and appeal flow; change history and account audit log.

## 4. Ad products and placements
1. **Sponsored Search** — clearly labelled sponsored results within relevant search queries.
2. **Featured Category** — featured brand/product tile in a relevant category.
3. **Homepage Spotlight** — premium banner or campaign tile with responsive creative.
4. **Sponsored Product** — sponsored listing in browse/category feeds.
5. **Brand Store Spotlight** — promoted brand/seller storefront.
6. **Festival Takeover** — limited-time campaign placement during Kejetia’s signature sale; capped and scheduled.
7. **Deals & Coupons** — branded offers and trackable coupons.
8. **Content/Video Ads** — optional later phase, only after upload moderation, accessibility and media delivery controls are ready.
9. **B2B / Wholesale Spotlight** — ads aimed contextually at merchants buying wholesale, if the marketplace supports this segment.

Rules: sponsored units must visibly say “Sponsored” or “Ad”; ads cannot be disguised as organic reviews or editorial recommendations. Placement availability must be real, not fictional. Do not promise impressions or conversions unless supported by inventory and measurement.

## 5. Campaign review and delivery lifecycle
Draft → Submitted → Policy/creative review → Approved or Rejected (with reason) → Scheduled → Active → Paused/Ended → Reporting/Invoice → Archived.

- Check malware, redirect chains, broken links, deceptive UX, prohibited content, copyright/trademark complaints and landing-page consistency.
- Review destination pages as well as creative; require evidence for material price, discount, health, environmental or performance claims.
- Store reviewer, timestamp, policy reason and creative version for every decision.
- Allow resubmission and appeal; emergency pause/kill switch for policy, security or consumer harm.
- Run budget, date, frequency and placement caps server-side.
- Do not charge for rejected or undelivered campaign inventory. Clearly define whether billing is prepaid or postpaid and how unused balances are refunded.
- Prevent advertisers from bidding on competitor trademarks in misleading ways and prohibit fake scarcity, fake countdowns and fake discount claims.
- No fake reviews, bought ratings, fabricated traffic, click farms or forced clicks.

## 6. Admin / super-admin tools
- Separate permissions: advertising reviewer, campaign operations, finance, support and super-admin.
- Business verification queue and risk flags.
- Creative/landing-page review queue, policy reason library and appeals.
- Campaign placement calendar and inventory availability.
- Pricing and rate-card configuration with effective dates; do not hardcode money values in UI.
- Ad slot frequency caps, category exclusions, brand safety lists and block/allow lists.
- Pause, refund/credit, dispute and fraud escalation controls.
- Payment/settlement reconciliation; immutable ledger-style billing events.
- Advertiser and campaign performance dashboards; CSV export with permission controls.
- Audit trail for admin actions, role changes, rate changes and refunds.
- Campaign reporting and export should never expose another advertiser's customer-level or commercially sensitive data.

## 7. Pricing and billing model
Begin with a configurable rate card and pilot; do not commit to fixed prices until traffic, available inventory, conversion measurement and advertiser demand have been validated. Offer:
- Fixed sponsorship packages for homepage/category placements.
- CPC (cost per valid click) for sponsored search/listings.
- CPM (cost per thousand valid impressions) for awareness inventory.
- Fixed duration for event sponsorship and brand showcases.
- Optional agency service fee, clearly disclosed.

The rate card must show currency, taxes/fees, placement, dates, estimated delivery basis, creative specifications, cancellation terms and refund policy. Support local payment methods only once configured and tested. Reconcile payment-provider webhooks server-side, use idempotency keys, guard against duplicate charges, and never trust browser-submitted payment status. Flag abnormal click/impression patterns and provide a dispute path.

## 8. Suggested launch packages (illustrative, not yet market prices)
| Package | Suitable for | Proposed inventory | Commercial model |
|---|---|---|---|
| Market Starter | Local shops and small sellers | Sponsored listing + basic report | Low-budget CPC pilot |
| Category Leader | Brands and growing retailers | Category spotlight + sponsored products | Weekly or monthly fixed package |
| Homefront Spotlight | Established brands | Homepage creative + relevant category visibility | Fixed period with inventory cap |
| Festival Partner | Brands supporting the signature event | Festival hub branding + featured offer | Limited sponsorship slots |
| Official Festival Partner | Anchor partner | Main campaign branding across event surfaces | Individually negotiated; approval required |

Publish final prices only after inventory capacity and launch performance are measured. Clearly distinguish paid reach from guaranteed sales.

## 9. Measurement and advertiser privacy
- Define impression and valid-click rules; deduplicate where technically feasible.
- Filter bots, accidental/repeated clicks and known invalid traffic.
- Keep event timestamps and campaign/creative IDs for reconciliation.
- Attribute conversions only through documented events and consent-aware tracking; avoid collecting unnecessary customer data.
- Provide aggregate reports by campaign, placement, time and broad region where sample size protects privacy.
- Set documented retention windows; restrict raw event access and audit exports.
- Explain measurement limitations and attribution windows to advertisers.
- Never sell personal customer data to advertisers or reveal users' identities via reports.

## 10. Company and ad safety policies
Prohibit illegal goods/services, counterfeit goods, scams, malware, phishing, impersonation, false claims, undisclosed advertorials, political or issue ads without a dedicated legal review path, exploitative targeting, discriminatory exclusions, and any content that violates platform policy or applicable law. Regulated products must receive specialist review and required warnings. Establish an emergency takedown, complaint and appeal process.

## 11. Kejetia Market’s signature annual shopping event
### Recommended name: Kejetia Big Market Festival
**Tagline:** “Big Deals. Local Pride. One Big Market.”
**Campaign identity:** warm market colours, premium green/cream brand system, Ghanaian craft/market motifs used tastefully, bold readable offer cards and one distinctive festival mark. Avoid imitating another marketplace's event branding.

Why it can be ownable:
- **Market Opening Deals:** timed drops from local sellers at event launch.
- **Kejetia Golden Basket:** weekly curated bundle of complementary products.
- **Made in Ghana Showcase:** a dedicated discovery lane for Ghanaian makers, SMEs and local brands.
- **Wholesale Power Hours:** time-limited bulk-buy offers for traders and SMEs.
- **Neighbourhood Price Hunt:** region/city-based deal discovery without fake scarcity.
- **Big Basket Challenge:** shoppers unlock a transparent reward after eligible purchases (terms, eligibility, caps and expiry clearly stated).
- **Festival Passport:** collect stamps from eligible categories/sellers and unlock a disclosed reward.
- **Verified Deal Badge:** only for offers whose reference price, discount and stock are checked.
- **Community Champion Awards:** customer-voted seller recognition with anti-fraud controls and published criteria.
- **Live Market Moments:** seller demonstrations and product stories, later phase after livestream safety/moderation is ready.
- **Brand Partner Row:** paid, labelled sponsor placements in the festival hub.

### Proposed event calendar
- **Build-up (4 weeks):** seller recruitment, advertiser sponsorship sales, verified deal submissions, teaser content and wishlist collection.
- **Launch week:** opening deals, flagship homepage placement, category showcases and campaign tracker.
- **Festival week:** rotating daily themes (Tech & Home, Fashion & Beauty, Food & Household, Business & Wholesale, Made in Ghana).
- **Final 48 hours:** “Last Call at the Market” — only real, confirmed offers with accurate end times and stock.
- **After-event (7 days):** seller and advertiser reporting, customer feedback, refunds/disputes, fraud review and public impact summary.

### Safeguards for festival claims
- Require a genuine reference price and offer period; monitor price increases immediately before the event.
- Show stock/eligibility limits and the actual end time; avoid fake countdown timers.
- Terms for bundles, rewards, giveaways and voting must be public and fair.
- Sponsor units are labelled; organic ranking cannot secretly be sold.
- Publish seller participation rules, complaint routing and fulfilment/returns expectations.

## 12. Delivery roadmap
**Phase 1 — policy and manual pilot:** publish advertising policy, collect business enquiries, manually approve a small cohort and use only existing placements.
**Phase 2 — core product:** advertiser onboarding, campaigns, upload/preview, moderation queue, configurable rate card, checkout/billing, reporting, audit log and admin controls.
**Phase 3 — measurement and scale:** fraud detection, conversion tracking, agency access, automated invoices, campaign optimisation and more inventory.
**Phase 4 — festival:** festival landing page, seller deal tools, sponsor packages, schedule, coupon/reward engine and post-event reporting.

## Definition of done
- Server-side access controls cover every advertiser/admin endpoint.
- Paid placements are clearly labelled and do not secretly alter organic reviews.
- Approval, rejection, appeals, pauses, expiry and refunds are tested.
- Prices, dates and budgets are validated on the server and protected from race conditions.
- Billing/webhooks are signed, idempotent and reconcilable; no simulated payments in production.
- Invalid traffic, upload security, malware links, privacy and data retention are tested.
- Accessibility/mobile previews, real device checks, monitoring, backups and support procedures are complete.
- Final legal review and provider setup are complete before opening self-serve advertising publicly.
