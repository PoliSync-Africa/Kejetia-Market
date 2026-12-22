# Jobs & Careers — Product and Engineering Requirements

**Product:** Kejetia Online Mall  
**Status:** Implementation in progress; use the associated pull request and CI results for release readiness.  
**Data boundary:** Jobs & Careers uses the existing storefront MongoDB database through `getDatabase()`. It must not create a separate database.

## Product model

- A single Kejetia account can act as both a job seeker and a hirer.
- Jobs & Careers is a distinct product area at `/jobs`, reachable from the account workspace.
- Public discovery must include only active, unexpired, properly activated profiles and published vacancies.
- Direct marketplace sales remain buyer-to-vendor arrangements. Jobs & Careers fees are platform-service payments and do not introduce marketplace checkout or commissions.

## Pricing and lifecycle

- Job-seeker profile activation: **GH₵30 for 60 days**.
- Hirer package: **GH₵50 for up to two distinct vacancies for 60 days**. A third vacancy requires another package.
- A verified provider transaction is required before activating a profile or publishing a paid vacancy. Client redirects and client-provided payment state are never proof of payment.
- Drafts are free and do not start the 60-day term. Pending/failed/unresolved payments must not publish content.
- Send a notification seven days before expiry. At expiry, records leave public discovery immediately and become expired without a grace period.
- Manual renewal is supported for paid profiles and one or two eligible vacancies in a package.
- Auto-renewal must be opt-in, default off, and implemented only with a secure reusable-authorization lifecycle, verified charge reconciliation, revocation, and failure notifications. **Automatic recurring charges remain disabled until that separate lifecycle is completed and tested.**

## Drafts and concurrency

- Seeker profiles and vacancies can be saved as private drafts and resumed across devices.
- Draft writes are owner-scoped, size-limited, field-allowlisted, and version-checked. Stale versions return a conflict rather than silently overwriting newer work.
- Client request IDs make draft creation retry-safe. A draft is locked while its payment is unresolved.
- Autosave timestamps represent server-confirmed saves only. Failed saves must not be presented as successful.
- Submitted draft records may remain as current-state evidence; the system does not invent deleted drafts or field-level edit history.

## Job seekers and candidate discovery

- A profile supports headline, summary, skills, qualifications, experience, education, location, employment types, availability, and optional private CV metadata.
- Candidate discovery requires explicit discoverability consent, verified payment status, active status, and an unexpired term.
- Public candidate search must never expose email, phone, CV storage keys, private files, or hidden profile fields.
- CV uploads accept PDF/DOCX only, are size-limited, and use private object storage. Only the owner, an employer linked to an application with that CV attached, or a recent-MFA Super Admin with an audited reason can retrieve bytes.

## Vacancies and applications

- Vacancy fields include employer, title, description, duties, skills, qualifications, experience, location, work arrangement, employment type, salary disclosure, and application methods.
- Hirers may choose built-in Kejetia applications, direct contact, or an external URL. Direct contact details are public only when the hirer explicitly consents. External application links must use HTTPS and be labelled as leaving Kejetia.
- Built-in applications are unique per applicant/vacancy, owner-scoped, private, and track Submitted, Viewed, Shortlisted, Interview, Offer, Unsuccessful, and Withdrawn states.
- Candidate and employer notifications are persisted atomically with application changes.
- Employers can access attached CVs only for applications they own; applicants can withdraw non-final applications.

## Official Kejetia vacancies

- Official vacancies are fee-exempt only when created through the recent-MFA Super Admin workflow using the trusted server-side `KEJETIA_OFFICIAL_EMPLOYER_USER_ID` setting.
- Client-supplied `isOfficial`, `ownerId`, `paymentStatus`, or payment-reference values are never trusted.
- Official vacancies enter **Under Review**. Exemption does not bypass content validation or moderation. Approvals, rejections, pauses, and closures require reasons and audit records.

## Super Admin activity and privacy

- Jobs drafts, applications, and payment events are included in the platform-wide account activity timeline and summary counts.
- Private draft/application/CV metadata inspection requires a Super Admin session with recent MFA, a reason of at least ten characters, and a successful audit-log write before private content is returned.
- CV bytes use a dedicated recent-MFA, reasoned, audited retrieval route. Private storage keys are never returned to the browser or ordinary activity timeline.
- Coverage is release-scoped. Older/deleted records and prior field versions are reported as unavailable rather than fabricated.

## Engineering acceptance gates

- Unit/regression coverage for pricing, 60-day expiry, seven-day reminders, no grace period, draft ownership, idempotency, version conflicts, payment mismatch, duplicate applications, private CV authorization, official exemption, moderation, audit logging, and marketplace regressions.
- CI must pass type-check, lint, tests, production build, and exposed-secret checks.
- Browser QA at 320, 360, 390, and 430 px plus desktop, including signed-out states, failed saves, pending payment recovery, expiry, and MFA/audit failure paths.
- No merge or deployment without explicit approval and review of CI evidence.
