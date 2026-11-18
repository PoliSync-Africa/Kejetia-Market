# Kejetia Market seller registration and verification

**Account access:** `/seller/register`  
**Seller registration:** `/seller/onboarding`  
**Confirmation:** `/seller/registration-complete`  
**Release status:** seller registration flow merged to `main`; verify the live registration journey and required provider configuration before treating every production step as validated.

## Account access

The `/seller/register` page separates sign-in from seller registration. Existing authenticated buyers, including Google-authenticated users, continue with their current account rather than creating a duplicate buyer account. New sellers complete the five-page registration form, followed by a distinct confirmation page.

## Five registration pages and a separate confirmation page

The wizard shows one page at a time. The progress indicator reaches 80% on the fifth form page; a successful submission opens the separate confirmation page at 100%.

1. **Page 1 — Personal Data:** legal first name, surname and date of birth. Seller applicants must be at least **21 years old**.
2. **Page 2 — Email Address & Phone Number:** enter a unique email address and Ghana mobile number. Verify each with a one-time code on this page before proceeding. Email and phone fields lock after their respective verification. Landline numbers are not accepted.
3. **Page 3 — Password:** create and confirm a password of 8–128 characters with uppercase and lowercase letters, a number and a special character. The create and confirm password fields have separate show/hide controls. An existing signed-in buyer keeps their current account password.
4. **Page 4 — Shop:** choose Individual or Company; provide the shop name, applicable business details, shop address, GhanaPostGPS digital address and dispatch address. Shop city is restricted to **Accra** or **Kumasi**, with region mapped automatically. The business certificate number is optional; the registered company name and applicable company documents are handled separately.
5. **Page 5 — Biodata & Documents:** provide Ghana Card number and front/back images, a passport-size photo, applicable company registration documents, age-eligibility confirmation, identity-processing consent and agreement to applicable Kejetia policies.
6. **Page 6 — Confirmation:** a separate completion page says the shop has been successfully created, identifies the shop name, gives an **average review time of five business days**, and explains that product publishing remains unavailable until seller approval.

Seller registration remains Ghana-only. Both the interface and server restrict supported shop locations to Accra (Greater Accra Region) or Kumasi (Ashanti Region). The server does not trust a modified browser's city, region, age or consent values.

## OTP and duplicate-account protections

- Email verification and mobile verification are both mandatory before the user advances from page 2.
- Each email and phone value is checked against existing accounts before OTP issuance and again at final submission. Mobile numbers must be entered as exactly 13 characters in the canonical international format `+23354` followed by seven digits (for example `+233541234567`). Local formats, missing country codes, other prefixes, incorrect lengths, spaces, and punctuation are rejected rather than silently normalized. The shared server-side validator is also used for phone sign-in, seller OTP, delivery-address and order creation, advertiser contacts, staff creation, and mobile-money payouts.
- Once verified, the UI locks the value; the server binds each proof token to the challenge, contact value and (when applicable) existing signed-in account.
- OTP codes are stored as HMAC hashes, expire after 10 minutes, have rate limits and bounded failed attempts. Verification tokens are random, stored as hashes, expire, and are consumed when the seller application is submitted.
- Email and SMS provider configuration is required. Email OTP uses Brevo; SMS OTP uses Arkesel. Missing provider configuration fails closed rather than pretending a verification succeeded.

## Verification, documents and review controls

- Ghana Card number/front/back and passport-size photo are required. Company applicants must supply the applicable company registration document; the business certificate number field on page 4 is optional.
- Identity files remain in private storage and are never served as public product images.
- Age eligibility is checked by the client and by the seller APIs. Page 5 records the explicit 21+ confirmation with the seller agreement acceptance.
- Seller application data, account status changes and challenge consumption are kept within the existing transactional flow for signed-in users; duplicate or already-submitted applications remain blocked.
- Super Admin approval remains required before product publishing. Approval also re-checks the recorded date of birth and blocks invalid dates or applicants under 21, in addition to email/phone verification and applicable company-document checks.

## Confirmation email

After a seller profile is successfully submitted, Kejetia Market sends a professionally branded confirmation email, when the email provider is available. It confirms the shop has been created, gives the five-business-day average review time, explains that approval is required before product listings can be published, and uses Kejetia Market branding and Seller Centre links—not Jumia branding or domains.

## Draft recovery and privacy

The optional “Save shop details in this tab” setting saves a limited set of shop-only fields in session storage. It excludes names, date of birth, email, phone, passwords, OTPs, Ghana Card data, company details and uploaded files. Identity documents remain private and must be handled through permission-gated, auditable review flows.

## Required configuration before production

- `ARKESEL_API_KEY` and `ARKESEL_SENDER_ID` for SMS OTP delivery.
- `BREVO_API_KEY` and a verified `BREVO_SENDER_EMAIL` for email OTP and confirmation messages.
- `AUTH_SECRET` or `EMAIL_VERIFICATION_CODE_PEPPER`, a stable secret of at least 32 characters, for hashing verification codes and tokens.
- Existing private document storage credentials and MongoDB configuration needed by the seller signup flow.

Do not commit credentials. Before production rollout, test each delivery service with controlled test accounts and verify sender identity, expiry, throttling and recovery behavior.

## Release checklist

- [ ] CI type-check, lint, production build, secret scan and isolated MongoDB integration tests pass on the final commit.
- [ ] Verify email OTP and SMS OTP delivery, expiry, wrong-code limits and resend throttling.
- [ ] Test duplicate email/phone rejection and confirm verified values cannot be changed or reused.
- [ ] Test the age boundary (under 21 and 21+), Accra/Kumasi-only rule, optional certificate number and applicable Company document validation.
- [ ] Test both new seller signup and a signed-in buyer applying without creating a duplicate account.
- [ ] Confirm KYC files stay private and product APIs reject pending sellers.
- [ ] Verify the deployed flow against this document after each registration UI or API change.
- [ ] Confirm provider configuration and run controlled end-to-end tests before declaring registration fully production-verified.
