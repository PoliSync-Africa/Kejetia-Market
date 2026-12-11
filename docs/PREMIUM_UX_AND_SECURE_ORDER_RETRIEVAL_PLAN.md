# Kejetia Online Mall — Premium UX and secure order retrieval plan

## Confirmed direction
- Preserve the existing vivid-orange brand identity, but use a restrained, professional interface.
- Header and top chrome must use straight/square edges rather than rounded top corners.
- Rebuild buyer login/sign-up visual hierarchy without weakening existing authentication, email/phone verification, age checks, seller approval, MFA, or role permissions.
- Keep animations purposeful, lightweight, keyboard accessible, and compatible with `prefers-reduced-motion`.
- Use the existing Next.js/React/TypeScript stack and existing design conventions before adding dependencies. Evaluate 21st.dev and React Bits components for accessibility, licensing, bundle size, maintenance, and fit; do not copy components blindly.
- Preserve the direct buyer-to-vendor marketplace model: no new marketplace checkout and no platform commission on new direct deals.

## Order tracking: approved security model
1. Buyers have an authenticated order-history view limited to their own records.
2. Vendors must be authenticated, approved, and authorized for the specific deal/order before reading or updating it.
3. A six-digit retrieval code is generated server-side using a cryptographically secure random generator. It is not a sequential order ID.
4. Store only a keyed hash of the code where feasible; enforce expiry/rotation policy, rate limiting, attempt limits, and generic errors to resist enumeration.
5. Code-only lookup must never expose buyer name, phone, full address, delivery contact details, or another seller's records.
6. If a code is used for buyer retrieval, require a second factor or authenticated buyer session and verify ownership. Vendor retrieval requires session role plus explicit ownership check.
7. Persist an audit trail for code creation, failed attempts, successful retrievals, and status changes without logging raw codes or unnecessary personal data.
8. Capture the agreed price and currency, product description, quantity, vendor and buyer references, delivery person's name/contact, origin, destination town/address, delivery notes, status, and timestamps. Validate and bound all user-provided strings server-side.
9. Maintain historical completed/cancelled deals and separate them from outstanding/awaiting deals in the UI.
10. Because the platform is designed for direct buyer-vendor agreements, model this as a direct-deal record rather than reviving checkout/payment processing. Do not assume platform escrow or payment verification.

## UX acceptance criteria
- Orders page has clear sections/tabs for **Order history** and **Retrieve an outstanding order**.
- Retrieval form accepts exactly six digits, supports paste, has accessible labels, clear loading/error/success states, and does not leak whether an arbitrary code exists.
- History shows status, agreed amount, product summary, destination at a privacy-appropriate level, and last update. Sensitive details are revealed only after the correct authenticated ownership check.
- Vendor workspace allows an approved vendor to create/update a direct-deal record only for their own business and issue the buyer retrieval code through a safe display-once flow.
- Login/sign-up pages have consistent spacing, compact typography, visible validation, password visibility controls, mobile responsiveness, keyboard navigation, and screen-reader status announcements.
- No header/top-edge rounding. Product-card rounding is not changed by this header-only refinement.
- Avoid new animation libraries unless an evaluated component materially improves UX and does not introduce disproportionate bundle or maintenance cost.

## Verification required before merge
- Run formatting/lint, TypeScript/build, relevant existing order/auth tests, and new tests for code generation, expiry, rate limits, authorization, ownership isolation, generic invalid-code responses, and PII redaction.
- Manually verify desktop and mobile breakpoints, keyboard focus, reduced-motion behavior, and screenshots for the header, sign-in, sign-up, order history, and retrieval form.
- Confirm no change to deployment, branch protection, payments, vendor subscriptions, or other business rules.
- Do not merge or deploy until the owner explicitly approves after reviewing the preview and verification results.

## Implemented in this branch
- Added a separate `direct_deals` record model through the direct-deal API; historical checkout orders and payment records are not repurposed.
- Added an approved-vendor workspace to create deals linked to an existing email-verified buyer account, record agreed terms and bounded delivery details, and update only permitted deal-status transitions.
- Added buyer history and a six-digit retrieval form. The retrieval endpoint requires an authenticated buyer and matches both the keyed code hash and that buyer's account; invalid, expired, or other-account codes receive the same not-found response.
- Codes are generated with a cryptographically secure random generator, HMAC-hashed using the existing `ORIGIN_VERIFY_SECRET`, displayed once after creation, and expire after 30 days. Retrieval attempts are capped at 10 per buyer per hour. Audit records contain actor/deal references and action names, never the raw code.
- Added focused tests for code format, keyed hashing, input bounds, and owner-scoped retrieval safeguards.

The implementation is not considered release-ready until CI, build/typecheck, security tests, and a visual review pass. No merge or deployment should occur while any required check is failing. The UI exposes the new workflow from the existing buyer order centre and approved-vendor workspace.
