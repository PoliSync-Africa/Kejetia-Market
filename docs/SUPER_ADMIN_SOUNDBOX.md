# Super Admin Platform Experience & Soundbox

## Purpose
A Super Admin-only staging workspace for reproducible diagnostic evidence and local audible alerts. This first increment is an observability foundation, not a complete end-to-end journey runner or physical payment soundbox integration.

## Availability and access
The API is enabled only in production-mode Render services with a known service ID, a known non-main branch, and SUPER_ADMIN_MFA_STAGING_MODE=true. Both read and write endpoints require the existing Super Admin session with recent MFA. All database operations use the shared getDatabase helper so existing staging database isolation remains authoritative.

## What it measures
- Public health endpoint result and database reachability.
- Approximate elapsed health-request time and browser navigation timing for the current page.
- Current viewport dimensions.
- Timestamped bounded diagnostic events.
- Optional browser-generated pass, warning, and failure tones.

Events are stored in the super_admin_soundbox_test_events collection in the selected staging database. The API validates event types, outcomes, route, timing, viewport and bounded detail strings. The UI shows the newest 30 records.

## Explicit limitations
- No account creation, OTP delivery, seller approval, advertising purchase, checkout, payment, refund or payout operations.
- No external payment-provider calls, transactional messages, or physical soundbox hardware connection.
- No confirmation of external provider uptime.
- A single browser timing is not representative of all real users. Real-user monitoring, privacy-conscious analytics, user feedback, and browser-driven end-to-end journeys remain follow-up work.
- The sound is generated locally in the browser and is not a hardware notification.

## Safety requirements
- Production observations remain read-only. Never run synthetic purchase, refund, or payout flows against production.
- Do not change payment accounting, provider webhooks, or the existing 5% marketplace commission.
- Preserve Super Admin authentication, recent-MFA enforcement, and staging database isolation.
- Future automated journeys must use synthetic test accounts and provider sandbox credentials.
- Never record passwords, OTPs, payment credentials, full personal identifiers, or raw request bodies in diagnostic details.

## Next increments
1. Add browser-driven staging journeys for buyer sign-in, product discovery, cart, seller registration, advertising, and simulated checkout outcomes.
2. Connect privacy-conscious error and real-user performance telemetry with explicit source labels and confidence.
3. Add severity thresholds, incident deduplication, alert delivery options, and a vendor adapter after the hardware model and documented sandbox API are known.
4. Produce prioritized reproducible defect reports and regression verification records.
