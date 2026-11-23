# Kejetia Market Analytics & AI Intelligence Centre

## Access

Open **Super Admin → Analytics & AI Intelligence** at `/super-admin/analytics`. The page and its data APIs require the existing server-side Super Admin session plus recent MFA verification. If verification has expired, the page returns to the verification flow and then resumes the Analytics Centre. Do not expose these APIs through buyer, seller, advertiser, or ordinary staff roles.

## First-party analytics and consent

The first-party event collector stores only events that arrive with an explicit `consent: true` signal and after the browser has saved analytics consent in `kejetia-cookie-preferences`. If analytics is not enabled, the tracker does not create or send visitor/session identifiers. Withdrawing analytics consent clears the identifiers from the browser. Private account, checkout, order, seller, advertiser, staff and administrative paths are excluded by both the browser tracker and the server event collector, including paths submitted directly to the API.

The collector currently measures:
- Page views.
- Product views when a product detail route or storefront product-detail modal is opened.
- Storefront search submissions and search routes.
- Legacy `add_to_cart` event definitions may remain in historical analytics data, but the active open-marketplace journey does not create cart items.
- Legacy `begin_checkout` and purchase events may remain for historical platform transactions; they must not be interpreted as active checkout activity for new direct seller-arranged sales.
- Purchases only after the Paystack verification endpoint confirms the order is paid.

These events are not a substitute for server-side order and payment records. Compare tracked purchase events with verified paid orders when reviewing conversions. Events may be missing for users who do not consent, browsers that block storage, or routes not instrumented.

Stored paths exclude query strings and fragments. Path traversal, encoded separators, external-style paths, and private paths are rejected; public ID-like path segments are normalized. For non-page events originating on a private flow, the event path is reduced to `/` rather than recording the private route. Referrer data is reduced to a hostname or a cleaned campaign source. Random visitor/session identifiers are hashed server-side; raw IP addresses and full referrer URLs are not collected by this feature. Analytics event documents expire after 400 days. Do not add names, email addresses, phone numbers, order references, search query values, payment references, or other personal data to event properties.

## Google Search Console

Configure these variables in the production secret manager:
- `GOOGLE_SEARCH_CONSOLE_CLIENT_ID`
- `GOOGLE_SEARCH_CONSOLE_CLIENT_SECRET`
- `GOOGLE_SEARCH_CONSOLE_REFRESH_TOKEN`
- `GOOGLE_SEARCH_CONSOLE_SITE_URL` — the exact verified property URL, for example `https://kejetiaonlinemall.com/` or the corresponding domain property format accepted by Search Console.

The refresh token must have read access to the selected Search Console property (OAuth scope `https://www.googleapis.com/auth/webmasters.readonly`). Never commit OAuth credentials or tokens. Search Console data has provider reporting delays; this integration defaults to a completed date range ending three days before today. A configured token does not guarantee access: confirm that the connected Google identity can read the configured property.

The current integration reports Google Search Console query clicks, impressions, CTR, and average position. Other search engines are not connected by this integration.

## AI Analyst

Without `GEMINI_API_KEY`, the analyst provides deterministic rule-based observations from aggregate metrics. With the key configured, it may request an additional summary from the configured `GEMINI_ASSISTANT_MODEL`. Only aggregate metrics and sanitized route paths are sent to Gemini, never user-level events or account details. Model-generated statements should be treated as recommendations, not verified facts; the API includes its evidence and limitations.

## Reports and scheduled generation

Manual snapshots are created from the dashboard. CSV exports include aggregated metrics; **Print / Save PDF** uses the browser print dialog. Reports are stored in the `marketplace_analytics_reports` collection. This feature stores snapshots; it does not email them.

The GitHub Actions workflow `.github/workflows/analytics-reports.yml` creates completed daily, weekly, monthly, quarterly, and annual snapshots on schedule, and supports manual workflow dispatch. Configure repository Actions secrets:
- `PRODUCTION_SITE_URL` — the production base URL, without a trailing slash required.
- `CRON_SECRET` — must exactly match the production application secret used by other cron routes.

The cron endpoint requires `Authorization: Bearer <CRON_SECRET>`. Its POST path is explicitly included in the production middleware's direct-origin bypass allowlist, and the handler independently verifies the bearer secret before querying data. Keep workflow permissions read-only and do not expose the secret in logs or workflow output.

## Operational checklist

1. Deploy only after CI passes and the PR is reviewed and merged through the normal release process.
2. Configure Search Console credentials and the two scheduled-workflow secrets separately from Git.
3. Verify analytics consent and withdrawal in a browser before interpreting visitor counts.
4. Verify consent gating and public product-view, search, seller-contact, and registration events. Treat legacy cart/checkout event totals as historical or inactive unless instrumentation is explicitly reintroduced and approved.
5. Compare marketplace order and ledger metrics with the existing finance view; these are sourced independently of optional visitor analytics.
6. Confirm the scheduled workflow succeeds before relying on periodic snapshots.
