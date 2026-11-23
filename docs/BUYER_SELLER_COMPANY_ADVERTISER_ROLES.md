# Kejetia Market Buyer, Seller, Company, and Advertiser Roles Policy

**Status:** Product and access-control requirements  
**Applies to:** Kejetia Market web and mobile interfaces, APIs, administrative tools, and connected services  
**Related policy:** [Role Hierarchy and Super Admin Security Policy](ROLE_HIERARCHY_AND_SUPER_ADMIN_SECURITY_POLICY.md)

This document defines the intended responsibilities, interface experience, and strict access boundaries for buyers, sellers, companies, and advertisers. It is a policy and implementation specification, not proof that every listed feature is currently implemented.

## 1. Core principles

1. A user receives only the capabilities required for their role and approved account status.
2. Authentication proves account identity; it does not, by itself, grant seller, company, advertiser, staff, or Super Admin privileges.
3. Every protected operation must be authorized server-side. Hiding a button or navigation item is not security.
4. Enforce resource ownership: users may read or change only records they own or are explicitly authorized to administer.
5. Deny access by default when role, permission, verification, or account status is missing, invalid, suspended, or uncertain.
6. Role combinations require explicit grants. Company status does not automatically grant seller or advertiser privileges.
7. Sensitive actions must be auditable, and user-facing errors must not disclose private data or security secrets.

## 2. Buyer / Customer

### Purpose
A buyer browses the marketplace, purchases products, pays for orders, and receives deliveries. Public registration must create a buyer account by default.

### Responsibilities
- Provide accurate account, contact, payment, and delivery details.
- Review product information, seller details, prices, delivery terms, and applicable fees before placing an order.
- Pay through supported payment channels and cooperate with legitimate order verification.
- Use reviews, complaints, returns, and disputes honestly and respectfully.
- Protect credentials, report suspected fraud, and comply with marketplace rules.

### Interface experience
- Storefront with product search, categories, filters, sorting, product details, and media-supported promotional placements.
- Product catalogue, search, filters, product details, saved items, and direct seller contact. No active buyer cart or platform checkout for new marketplace purchases.
- Product details must clearly explain that buyers and sellers independently arrange payment and delivery.
- Order history, payment status, shipment tracking, delivery notifications, returns, complaints, and support.
- Own profile, saved addresses, preferences, reviews, and account security settings.

### Registration flow
- The public registration page must offer two explicit choices: **Buyer** and **Seller**.
- Buyer registration collects the required personal details, email address, password, date of birth, and legal acceptance. Email verification with a one-time code is mandatory before account creation. A Ghana mobile number and phone OTP verification are optional; buyers may skip phone verification and complete it later in account settings. Buyer registration creates a buyer account only and must not grant seller privileges.
- Seller registration is one complete guided process: collect the account credentials and personal details, date of birth, phone, Ghana Card number, GhanaPostGPS address, town/city, region, shop location, store name, business type, store description, required Ghana Card front/back images, passport-size photo, and seller-verification consent. The business registration certificate is optional.
- The seller account and seller profile must be created atomically in the same registration request. The user is created with role `seller` and seller status `pending`; the seller profile is also `pending`. Do not create a buyer account first and ask the user to repeat their details in a separate application.
- Identity documents must be validated and stored in private document storage, never public product-image storage. Super Admin reviewers may view the three identity images only through an authenticated, application-scoped endpoint; never expose bucket keys or public URLs. If registration fails after temporary document upload, attempt cleanup and do not leave a partially created user/profile.
- The server validates the date of birth and calculates age. Seller applicants must be at least 18. A client-submitted age is never trusted.
- Seller functionality remains unavailable until Super Admin approval. An existing buyer may still start seller onboarding later through the Seller Centre; that separate upgrade path must validate the DOB already stored on their account.

### Access boundaries
- Buyers can access and update only their own profile, saved items, eligible historical orders, and reviews.
- Buyers cannot modify listings or inventory, access other customers' private information, approve their own refunds, alter fees, or access company, advertiser, staff, or platform administration records.
- Becoming a seller requires a separate onboarding and approval process.

## 3. Seller / Merchant

### Purpose
A seller is an individual or business approved to list products and fulfil orders on the marketplace.

### Responsibilities
- Provide accurate identity and business details and complete required verification.
- Publish genuine products with accurate descriptions, prices, images, availability, and stock.
- Honour confirmed orders, maintain inventory, and dispatch within stated timeframes.
- Enter accurate shipment tracking details, including sender name, phone number, vehicle registration, and dispatch time where the workflow requires them.
- Respond to buyer questions and handle returns, complaints, and eligible refunds according to marketplace policy.
- Comply with applicable product safety, consumer protection, tax, and marketplace requirements.

### Interface experience
- Seller dashboard for listings, inventory, orders, store status, and performance.
- Product creation/editing, image upload, categories, variants, prices, stock, and listing status.
- Order processing and dispatch workflows with clear status history.
- Shipment tracking updates and delivery information.
- Customer communication, disputes, returns, and support.
- Subscription status, promotion billing, relevant historical financial records, verification status, and account settings. Historical commission and payout records remain available for audit.

### Access boundaries
- Sellers can manage only their own permitted store, listings, stock, and assigned orders.
- Seller privileges require the approved seller status wherever the feature depends on approval.
- Sellers cannot access another seller's private records, approve their own verification, mark an order paid without verified payment, alter platform-wide fees, or release their own payouts through administrative controls.
- Sellers cannot grant themselves company, advertiser, staff, or Super Admin privileges.

## 4. Company / Organization

### Purpose
A company account represents a verified or otherwise appropriately reviewed organization using Kejetia Market for legitimate business purposes. Company membership alone does not grant seller, advertiser, or administrative permissions.

### Responsibilities
- Provide truthful organization, representative, billing, and verification information.
- Designate authorized representatives and remove access when it is no longer needed.
- Keep contact, billing, and business details current.
- Ensure submitted business claims and media are lawful and accurate.
- Protect account access and comply with marketplace, privacy, payment, and applicable legal requirements.

### Interface experience
- Company profile and verification status.
- Organization details and authorized-user management, if enabled.
- Company-specific invoices, billing history, payment status, and reports.
- Campaign tools only where a separate advertiser permission is granted.
- Seller tools only where a separate seller account/status is granted.
- Support, policy notices, and review/appeal status.

### Access boundaries
- Company users can access only their organization's records and the functions explicitly assigned to them.
- Company membership does not permit access to other organizations' information, buyer personal data, seller inventory, payment credentials, or platform-wide finance.
- Company representatives must not automatically receive all organization permissions; apply least privilege.
- A company that sells products must separately qualify for seller privileges. A company that advertises must separately obtain advertiser access.

## 5. Advertiser / Campaign Manager

### Purpose
An advertiser is an authorized individual or organization paying to promote approved products, services, or campaigns through permitted Kejetia Market placements.

### Responsibilities
- Submit accurate campaign details, business information, creative media, and destination links.
- Select only placements, dates, audiences, and budgets offered by the campaign planner.
- Pay applicable advertising charges and taxes.
- Ensure ads are truthful, lawful, properly licensed, and compliant with platform policy.
- Respect privacy, consent, targeting, and data-minimization requirements.
- Avoid fraudulent clicks, impressions, misleading claims, prohibited goods, and attempts to evade moderation.
- Respond to rejection notices and correct or appeal campaigns through approved processes.

### Interface experience
- Campaign planner showing available placements and their media formats.
- Media-supported creative upload and preview for supported image/video formats.
- Placement, scheduling, duration, budget, and payment controls.
- Submission and moderation status, including pending, approved, rejected, paused, and ended states where implemented.
- Campaign pause/resume/end controls where permitted.
- Reporting for available metrics such as impressions, clicks, spend, and conversions when measurement is supported.
- Billing history, invoices, notices, and appeal/support workflows.

### Access boundaries
- Advertisers can manage only their own campaigns, creative assets, billing records, and reports.
- Advertisers cannot publish directly to a live placement without required approval.
- The campaign planner must constrain placement selection to approved options; advertisers cannot choose arbitrary system locations or bypass placement rules.
- Advertisers cannot access private buyer identities, personal contact information, payment credentials, or another advertiser's records.
- Advertiser status does not grant listing approval, staff management, platform fee changes, financial administration, or Super Admin powers.
- Only staff with the explicit `advertising:review` permission may perform advertising review. Advertisers must not approve their own campaigns.

## 6. Role and capability matrix

| Capability | Buyer | Seller | Company | Advertiser |
|---|---|---|---|---|
| Browse and purchase products | Yes | Yes | Yes | Yes |
| Manage own buyer profile and orders | Yes | Yes | Yes | Yes |
| Publish marketplace listings | No | Own approved store | Only with separate seller access | No |
| Manage seller inventory | No | Own inventory | Only with separate seller access | No |
| Manage organization representatives | No | No, unless separately authorized | Own organization, if enabled | Only if assigned company permission |
| Create advertising campaigns | No | Only with separate advertiser access | If advertiser access is granted | Yes |
| Approve advertising campaigns | No | No | No | No |
| Access platform-wide finance | No | No | No | No |
| Grant staff or Super Admin privileges | No | No | No | No |

A “Yes” indicates intended capability only; account status, verification, and feature availability still apply. Any role combination must be explicitly granted and checked server-side.

## 7. Shared interface and security requirements

- Navigation must show only relevant, authorized features for the current account.
- APIs and server actions must independently check role, permission, account status, and resource ownership.
- Client-submitted role names, prices, payment status, permissions, or ownership claims must never be trusted without server-side validation.
- Sensitive account or role changes must revoke affected sessions where appropriate and generate an audit record in the same transaction as the change. Privileged staff creation, permission changes, suspension, restoration, and legacy-role reassignment must require recent Super Admin MFA and a meaningful reason, and record the actor, target, timestamp, and relevant before-and-after role, permission, and suspension state. Audit failure must prevent the related mutation from committing. Audit metadata must not contain passwords, OTP/MFA codes, session tokens, or secrets.
- Display clear, respectful explanations for denied actions without revealing sensitive system details.
- Provide appropriate support and appeal channels for verification, moderation, suspension, payment, and dispute decisions.
- Keep personal and financial information private and visible only when needed for an authorized purpose.
- Do not imply a payment succeeded until the payment provider has verified it.

## 8. Age assurance and parental guidance

- Date of birth is mandatory during every new account registration, including buyer registration and seller onboarding.
- The server validates the supplied calendar date and calculates age; client-provided age values are never trusted.
- Date of birth is private account information and must not be exposed on public profiles, storefronts, or seller listings.
- Seller applicants must be at least 18 years old. A parent or guardian cannot use consent to bypass the seller minimum-age requirement.
- Users below 18 must not be enrolled in an ordinary buyer account until the age-appropriate, verified parent or legal guardian consent workflow is available and any applicable jurisdictional requirements are met.
- The guardian process must verify the adult's authority and consent; collecting an unverified guardian name, email address, or checkbox is not sufficient.
- Under-13 users must be blocked from account creation unless a separately approved legal and product policy establishes a lawful, age-appropriate alternative.
- Age thresholds and consent requirements must be configurable by jurisdiction. For Ghana, the platform's default adult threshold is 18.
- Access for minors, where legally permitted, must use age-appropriate privacy defaults, data minimization, parental guidance, and clear consent withdrawal and account-support procedures.

## 9. Implementation and verification status

This document defines intended policy and acceptance criteria. It does not establish that all company/advertiser dashboards, campaign workflows, delivery interfaces, reporting, or role combinations are implemented or production-tested.

Before declaring a capability operational:
1. Inspect its UI and server implementation.
2. Add automated tests for allowed and denied actions.
3. Verify ownership isolation between two separate accounts.
4. Test suspended, unverified, and wrong-role cases.
5. Verify relevant audit events and session invalidation.
6. Conduct controlled live tests only when separately authorized.

Known role-related implementation context: public registration offers buyer and seller account creation; seller signups create a pending seller profile with private identity-document references; seller inventory routes require an approved seller; the currently implemented staff advertising permission is `advertising:review`. Verify current source and production behaviour before treating these notes as complete.

**Change control:** This policy does not authorize production account deletion, database changes, environment-variable changes, permission changes, or other production configuration mutations.
