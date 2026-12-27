# Kejetia Online Mall seller registration and verification

**Account access:** `/seller/register`  
**Seller registration:** `/seller/onboarding`  
**Confirmation:** `/seller/registration-complete`  
**Release status:** seller registration flow merged to `main`; verify the live registration journey and required provider configuration before treating every production step as validated.

## One-account selling flow

The public signup page creates one personal Kejetia account. Email verification is required; a Ghana mobile number is optional contact information and is not phone-OTP verified during registration. Ordinary account creation requires the applicant to be at least 18 and to accept the current Terms and Conditions and applicable policies.

After signing in, the member can use the same account to:
- Post and manage personal listings without creating a second account or setting up a shop.
- Set up a shop optionally from the selling workspace.
- Manage their own listings, Direct Deals and listing analytics, subject to account eligibility and ownership checks.

Personal listings use the member's own contact details and the location entered for each listing when no shop details are available. Phone-call and WhatsApp numbers remain separate; an empty WhatsApp number means phone calls only. New personal listings are submitted for moderation and remain unpublished until approved.

Shop setup is optional. It must not force the member through the retired duplicate-account workflow, mandatory payout setup, mandatory Ghana Card upload, passport-photo upload or seller training. Existing approved shop profiles and account records must remain intact. Shop details may be added or updated later from the same account.

Vendor/shop eligibility is distinct from ordinary personal-account signup. Where a separate vendor eligibility rule applies, the server—not the browser—must enforce it. The ordinary signup page must not imply that creating a personal account automatically approves a shop or that a second account is required.

## OTP and duplicate-account protections

- Email verification is required before the user advances from page 2. A phone number is collected as contact information and is not OTP-verified during registration.
- Email is checked against existing accounts before email OTP issuance and again at final submission. Ghana phone values are validated and checked for duplicates as contact details, but are not phone-OTP verified during registration.
- The verified email is locked in the registration UI; the server binds the email proof token to its challenge, email address and (when applicable) existing signed-in account.
- OTP codes are stored as HMAC hashes, expire after 10 minutes, have rate limits and bounded failed attempts. Verification tokens are random, stored as hashes, expire, and are consumed when the seller application is submitted.
- Email provider configuration is required for registration verification. Email OTP uses Brevo; missing provider configuration fails closed rather than pretending verification succeeded. Birthday wishes use SMS notifications; password recovery currently uses email OTP. The legacy seller phone-OTP endpoints are retired. Any future phone OTP must be purpose-scoped to birthday wishes or password recovery, never registration.

## Shop eligibility, documents and review controls

- Ordinary personal-account registration is available from age 18. A member can post personal listings without shop setup; those listings remain subject to listing moderation.
- Shop/vendor onboarding is a separate optional capability on the same account. The applicable shop eligibility rules (including the current vendor age threshold) are enforced by the server and must not be presented as a requirement for ordinary account signup or personal listings.
- Ghana Card identity verification and related documents may be submitted through the applicable shop verification workflow. Business certificate number is optional unless a specific company-document rule applies. An identity badge is not awarded until the required review is completed.
- Identity files remain in private storage and are never served as public product images.
- Seller/shop application data, account status changes and challenge consumption remain within the existing transactional flow for signed-in users; duplicate or already-submitted applications remain blocked.
- Where the current shop application flow automatically approves an eligible vendor account, the server must first validate date of birth, age, email verification and applicable company-document checks. Product listings remain pending moderation until separately approved. Do not confuse listing moderation with shop eligibility.

## Confirmation email

After a vendor profile is successfully submitted, Kejetia Online Mall sends a professionally branded confirmation email, when the email provider is available. It confirms the shop has been created and the vendor account approved, explains that each product listing must pass separate moderation before publication, and uses Kejetia Online Mall branding and Vendor Centre links—not Jumia branding or domains.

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
- [ ] Test ordinary personal-account age boundaries (under 18 and 18+) separately from the shop/vendor eligibility age boundary.
- [ ] Test all 16 Ghana regions and town/city acceptance with GPS both omitted and supplied for shop onboarding, optional business certificate number, and applicable company-document validation.
- [ ] Test personal listing creation with no shop configured and optional shop setup from the same signed-in account without creating a duplicate account.
- [ ] Confirm KYC files stay private and product APIs reject pending sellers.
- [ ] Verify the deployed flow against this document after each registration UI or API change.
- [ ] Confirm provider configuration and run controlled end-to-end tests before declaring registration fully production-verified.
