# Kejetia Market seller registration and verification

**Account access:** `/seller/register`  
**Seller details and KYC:** `/seller/onboarding`  
**Status:** implementation reference for the account-access and seller-onboarding flow.

## Account sign-up and sign-in

The `/seller/register` page contains only the sign-in and basic account-creation interface. It has a familiar two-tab marketplace layout. An existing signed-in buyer—including a buyer who already has a Google-authenticated session—is recognized and can continue without creating a duplicate account.

New users create their basic Kejetia account and verify their email before signing in. Shop details, identity documents and seller-verification requirements are intentionally collected after sign-in at `/seller/onboarding`, not on the account-access screen. The basic account uses the existing buyer account system until the seller application is submitted and reviewed.

## Seller onboarding stages (four separate screens after sign-in)

The onboarding interface shows one stage at a time. Completing the current page with **Continue** validates that stage and advances to the next page; **Back** returns to the previous stage. The progress indicator shows the current stage out of four and its percentage (25%, 50%, 75% or 100%). The final stage submits the application.

1. **Personal and seller details** — choose Ghana and Individual or Company, then enter the applicant's legal name and date of birth, account email and Ghana mobile number.
2. **Account security and mobile verification** — new/guest registration paths create a password meeting the seller password policy; all applicants verify phone ownership using a one-time SMS code. Existing authenticated buyers reuse their account and do not create a duplicate.
3. **Shop and dispatch details** — registered company name and certificate number when applicable, store name, business type, description, region, town/city, street or market address, GhanaPostGPS, stock dispatch location and optional referral source.
4. **Identity documents and agreements** — Ghana Card number, front/back images, passport-size photo, and (for Company accounts) a business registration document. Required privacy/verification consent and agreement acceptance are recorded.

Only the fields for the current stage are displayed; the first stage combines the former country/account-type and personal-information sections. Sensitive personal details, passwords, OTPs and document uploads are not automatically stored in the browser draft.

## Existing accounts and buyer flow

- Buyer registration remains available at `/account` and retains the buyer account type.
- A signed-in buyer can open `/seller/register` to apply using the existing session; the seller wizard does not ask them to create a duplicate account or a new password.
- Existing seller profiles can reuse identity documents already in private storage. A changed email or phone invalidates the client-held OTP token and requires mobile verification again.
- New seller accounts must verify their email before signing in. The email verification page accepts only `/seller` or `/account` as its return destination.

## Verification and review controls

- SMS codes expire after 10 minutes; verification has attempt limits and request rate limits.
- Phone codes and verification tokens are stored as HMAC hashes, not plaintext. Verified challenge tokens are bound to the requested account/email/phone and expire.
- Seller application updates, the account status change, and the challenge consumption occur in one MongoDB transaction.
- Super Admin approval is blocked until email and phone are verified. Company applicants must have a business registration document on file before approval.
- Approval/rejection sends a status email when a contact email exists; notification failure does not reverse a committed review decision.
- Seller status remains pending until review. Public product APIs continue to require approved seller status.

## Draft recovery and privacy

The optional “Save shop details in this tab” control saves a small set of non-account shop fields in session storage. It deliberately excludes personal names, date of birth, email, phone, passwords, OTPs, Ghana Card numbers, company registration numbers and document files. It is tab-scoped and can be disabled by the applicant.

KYC files must be stored in the private document bucket and must not be exposed through public product-image URLs. Admin document-viewing endpoints should remain permission-gated and auditable.

## Required production configuration

Set these values in Render before enabling seller SMS verification:

- `ARKESEL_API_KEY` — a server-side Arkesel API key.
- `ARKESEL_SENDER_ID` — a sender ID registered and approved with Arkesel.
- `AUTH_SECRET` or `EMAIL_VERIFICATION_CODE_PEPPER` — a strong, stable secret of at least 32 characters used to hash phone verification codes and tokens.

Do not commit live credentials. The SMS endpoint intentionally returns a configuration error and refuses registration if the provider or pepper is missing. Test SMS delivery using a controlled test number before production rollout, and verify the sender ID and provider balance in the Arkesel dashboard.

## Status and release checklist

- [ ] Configure and test production SMS credentials and registered sender ID.
- [ ] Confirm email provider delivery for new seller verification and review-decision emails.
- [ ] Run CI (type-check, lint, production build and isolated MongoDB integration tests).
- [ ] Manually test new seller registration with email + phone OTP.
- [ ] Manually test a logged-in Google/buyer account applying without creating a second account.
- [ ] Test expired/wrong OTP, throttling, missing document, Company document, rejection/re-application and approval gates.
- [ ] Confirm KYC documents stay private and all seller product APIs reject pending sellers.
- [ ] Merge and production deployment require separate approval.
