# Kejetia Market Analytics & AI Intelligence Centre

## Modules

1. **Executive overview** — first-party public page views, estimated unique browser sessions, and Google Search Console impressions/clicks for the selected date range.
2. **Visitor analytics** — consent-gated pageview trends and top public page paths.
3. **Search-engine visibility** — real impressions, clicks, CTR, average position, top queries and landing pages from Google Search Console.
4. **Kejetia AI Analyst** — an on-demand Gemini analysis of aggregated report figures; recommendations are advisory and must be verified.
5. **Reports & calendar** — daily, weekly, monthly, annual or custom date-range reports, CSV export, and saved aggregate snapshots.

All reporting endpoints require a current Super Admin session and recent MFA. The reports endpoint limits a query to 370 days. Saved report snapshots expire after two years. This centre does not send scheduled email reports.

## Privacy controls and metric definitions

- The first-party tracker does not send pageview events unless the browser's saved `kejetia-cookie-preferences` has `analytics: true`.
- Only public routes are eligible. Query strings and fragments are not collected; authenticated, checkout, account, order, seller, staff and Super Admin routes are excluded.
- Analytics records do not store client IP addresses, account IDs, email addresses, raw visitor IDs, full referrer URLs, or full user-agent strings.
- The browser uses a random tab-session identifier. The server stores only a SHA-256 hash and aggregates it into daily estimated unique browser sessions. This is a count of browser sessions, not verified human visitors.
- Raw pageview events expire after 90 days. Daily totals and per-page daily aggregates are retained for reporting. A separate daily pseudonymous deduplication key expires after 120 days; aggregate unique-session counts remain in daily totals.
- Reports and saved snapshots use aggregated counts and public page paths, not raw events or account-level records.
- AI requests use only aggregated metrics and top public paths; they do not include account identities, visitor hashes, IPs, or order-level records. Requests are rate-limited and provider calls happen server-side.
- Search performance is Google Search Console data, not a measure of every search engine. Google may delay recent metrics. An unconfigured property or failed query is shown explicitly; a missing source is never represented as proof that traffic is zero.

## Google Search Console setup

1. Verify the site's Domain property or URL-prefix property in Google Search Console.
2. In Google Cloud, enable the Google Search Console API and create a service account.
3. Grant that service-account email access to the verified Search Console property with the least privilege needed to read performance data.
4. Set these Render service environment variables:
   - `SEARCH_CONSOLE_SITE_URL`: exactly the property identifier shown in Search Console (for example `sc-domain:kejetiaonlinemall.com` or the URL-prefix property URL).
   - `GOOGLE_SEARCH_CONSOLE_SERVICE_ACCOUNT_JSON`: the complete service-account JSON, stored as a server-side secret.
5. Redeploy through the approved release process, then refresh the centre. If Google returns authorization errors, verify the property string and service-account access.

Never place service-account JSON in a `NEXT_PUBLIC_*` variable or commit it to the repository.

## AI configuration

The analyst reuses the existing server-side `GEMINI_API_KEY`. Optionally set `GEMINI_ANALYTICS_MODEL` to a supported Gemini model available to the configured project. Missing AI credentials are shown as an explicit configuration message.

## Operations and release gates

- Tests cover public-path exclusion, date-range validation, consent gating, MFA controls, and Search Console configuration behavior.
- CI must pass before merge. The PR must be reviewed before merging, and production behavior must be verified before any further release or deployment authorization.
- Search Console and Gemini integrations require valid provider-side access. Code cannot create those authorizations automatically.
