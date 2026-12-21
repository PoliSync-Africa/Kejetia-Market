# Kejetia Online Mall seller registration and verification

**Account access:** `/seller/register`  
**Seller registration:** `/seller/onboarding`  
**Confirmation:** `/seller/registration-complete`  
**Release status:** seller registration flow merged to `main`; verify the live registration journey and required provider configuration before treating every production step as validated.

## Account access

The `/seller/register` page separates sign-in from seller registration. Existing authenticated buyers, including Google-authenticated users, continue with their current account rather than creating a duplicate buyer account. New sellers complete the five-page registration form, followed by a distinct confirmation page.

## Five registration pages and a separate confirmation page

The wizard shows one page at a time. The progress indicator reaches 80% on the fifth form page; a successful submission automatically approves the vendor account and opens the separate confirmation page at 100%. Product listings still require separate moderation and remain hidden until approved.

1. **Page 1 — Personal Data:** legal first name, surname and date of birth. Seller applicants must be at least **21 years old**.
2. **Page 2 — Email Address & Phone Number:** enter a unique email address and Ghana mobile contact number. Verify the email address with a one-time code before proceeding. The phone number is contact information only and is not OTP-verified during registration. Landline numbers are not accepted.
3. **Page 3 — Password:** create and confirm a password of 8–128 characters with uppercase and lowercase letters, a number and a special character. The create and confirm password fields have separate show/hide controls. An existing signed-in buyer keeps their current account password.
4. **Page 4 — Shop:** choose Individual or Company; provide the shop name, applicable business details, shop address, GhanaPostGPS digital address and dispatch address. Sellers may enter any town or city in Ghana and select any of Ghana’s 16 regions. The business certificate number is optional; the registered company name and applicable company documents are handled separately.
5. **Page 4 — Optional Identity Verification:** choose to submit a Ghana Card number and front/back images plus a passport-size photo for private identity review now, or skip this and request identity verification later from the Vendor Centre. Company accounts still provide the applicable company registration document. Age-eligibility confirmation and agreement to applicable Kejetia policies remain required.
6. **Page 6 — Confirmation:** a separate completion page says the shop has been successfully created, identifies the shop name, gives an **average review time of five business days**, and explains that product publishing remains unavailable until seller approval.

Seller registration remains Ghana-only, but shops may be located anywhere in Ghana across all 16 regions. The server validates the submitted region and does not trust a modified browser's age, consent or other protected values. Live GPS capture and reverse-geocoding are optional additional checks: applicants can submit using their declared address details if they do not grant location permission or the GPS service is unavailable. When GPS is supplied, it must resolve to Ghana and its region must match the declared region.

## OTP and duplicate-account protections

- Email verification is required before the user advances from page 2. A phone number is collected as contact information and is not OTP-verified during registration.
- Email is checked against existing accounts before email OTP issuance and again at final submission. Ghana phone values are validated and checked for duplicates as contact details, but are not phone-OTP verified during registration.
- The verified email is locked in the registration UI; the server binds the email proof token to its challenge, email address and (when applicable) existing signed-in account.
- OTP codes are stored as HMAC hashes, expire after 10 minutes, have rate limits and bounded failed attempts. Verification tokens are random, stored as hashes, expire, and are consumed when the seller application is submitted.
- Email provider configuration is required for registration verification. Email OTP uses Brevo; missing provider configuration fails closed rather than pretending verification succeeded. Birthday wishes use SMS notifications; password recovery currently uses email OTP. The legacy seller phone-OTP endpoints are retired. Any future phone OTP must be purpose-scoped to birthday wishes or password recovery, never registration.

## Verification, documents and review controls

- Ghana Card number/front/back and passport-size photo are optional at signup. Vendors who skip identity verification can submit the request later from the Vendor Centre; no identity badge is awarded unless the required review is completed. Company applicants must still supply the applicable company registration document; the business certificate number field remains optional.
- Identity files remain in private storage and are never served as public product images.
- Age eligibility is checked by the client and by the seller APIs. Page 5 records the explicit 21+ confirmation with the seller agreement acceptance.
- Seller application data, account status changes and challenge consumption are kept within the existing transactional flow for signed-in users; duplicate or already-submitted applications remain blocked.
- Super Admin approval remains required before product publishing. Approval also re-checks the recorded date of birth and blocks invalid dates or applicants under 21, in addition to email verification and applicable company-document checks.

## Confirmation email

After a vendor profile is successfully submitted, Kejetia Online Mall sends a professionally branded confirmation email, when the email provider is available. It confirms the shop has been created, explains the pending-review status, explains that approval is required before product listings can be published, and uses Kejetia Online Mall branding and Vendor Centre links—not Jumia branding or domains.

## Draft recovery and privacy

The optional “Save shop details in this tab” setting saves a limited set of shop-only fields in session storage. It excludes names, date of birth, email, phone, passwords, OTPs, Ghana Card data, company details and uploaded files. Identity documents remain private and must be handled through permission-gated, auditable review flows.

## Required configuration before production

- `ARKESEL_API_KEY` and `ARKESEL_SENDER_ID` for birthday-wish SMS notifications. Password recovery currently uses email OTP.
- `BREVO_API_KEY` and a verified `BREVO_SENDER_EMAIL` for email OTP and confirmation messages.
- `AUTH_SECRET` or `EMAIL_VERIFICATION_CODE_PEPPER`, a stable secret of at least 32 characters, for hashing verification codes and tokens.
- Existing private document storage credentials and MongoDB configuration needed by the seller signup flow.

Do not commit credentials. Before production rollout, test each delivery service with controlled test accounts and verify sender identity, expiry, throttling and recovery behavior.

## Release checklist

- [ ] CI type-check, lint, production build, secret scan and isolated MongoDB integration tests pass on the final commit.
- [ ] Verify email OTP delivery, expiry, wrong-code limits and resend throttling for registration.
- [ ] Confirm registration never requests or accepts phone OTP; any future phone OTP flow must be explicitly scoped to birthday wishes or password recovery.
- [ ] Test duplicate email/phone rejection and confirm the verified email cannot be changed or its token reused.
- [ ] Test the age boundary (under 21 and 21+), all 16 Ghana regions and town/city acceptance with GPS both omitted and supplied, optional business certificate number, and applicable Company document validation.
- [ ] Test both new seller signup and a signed-in buyer applying without creating a duplicate account.
- [ ] Confirm KYC files stay private and product APIs reject pending sellers.
- [ ] Verify the deployed flow against this document after each registration UI or API change.
- [ ] Confirm provider configuration and run controlled end-to-end tests before declaring registration fully production-verified.
