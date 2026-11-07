# Kejetia Market seller registration and verification

**Account access:** `/seller/register`  
**Seller details and KYC:** `/seller/onboarding`  
**Status:** implementation reference for the account-access and seller-onboarding flow.

## Account sign-up and sign-in

The `/seller/register` page uses two tabs: **Sign in** and **Create account**. Sign in uses the existing Kejetia account system; the Create account tab starts the dedicated seller-registration wizard at `/seller/onboarding` rather than creating a buyer account first. Buyer registration remains separate at `/account`.

An existing authenticated buyer—including a buyer with an active Google-authenticated session—is recognized and can continue with that same account. The flow does not create a duplicate account. New seller accounts are submitted through the existing seller-signup API after the seller completes the wizard and the required identity checks.

## Seller onboarding stages (Jumia-style four-screen sequence)

The onboarding interface shows only the fields for the current stage. **Continue** validates that page before advancing, and **Back** returns to the prior page. The progress indicator follows the supplied Jumia pattern: Stage 1 = 0%, Stage 2 = 25%, Stage 3 = 50%, and Stage 4 = 75%; after successful submission, the application is 100% complete and awaiting review.

1. **Country** — choose the country/region. Kejetia currently supports Ghana-based sellers only, so Local (Ghana) is available and International sellers are visibly marked as not currently supported. The form does not offer an unsupported country choice.
2. **Email & Phone** — legal first name and surname, date of birth, email address and Ghana mobile number. The current Kejetia minimum age is **18**, not Jumia's different age rule. Seller applicants must verify their Ghana mobile by one-time SMS code; landline numbers are not accepted.
3. **Password** — new applicants create and confirm a password of 8–128 characters including uppercase and lowercase letters, a number and a special character. An already authenticated buyer reuses the existing account and is not asked to create another password.
4. **Shop** — choose Individual or Company; supply any applicable registered company name and registration number, shop name, business type, description, Ghana region, town/city, shop address, GhanaPostGPS, dispatch location and optional referral source. The same final stage also preserves Kejetia's mandatory Ghana Card number and front/back images, passport-size photo, company registration document when applicable, verification consent, and platform-agreement acceptance. These checks must complete before the seller application is submitted.

The current flow deliberately does not claim support for international vendors because the seller APIs require Ghana-specific mobile verification, Ghana Card identity checks, GhanaPostGPS and one of the supported Ghana regions.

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
