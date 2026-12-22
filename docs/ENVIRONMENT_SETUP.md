# Environment and platform setup

## Required for the persistent catalogue
- `MONGODB_URI`: server-only MongoDB connection string with a least-privilege app user.
- `MONGODB_DB`: database name, default `KejetiaMarket`.

Create the database and indexes with a controlled migration/setup step. Index setup must not run automatically inside every web request.

## Required before customer accounts
- `AUTH_SECRET`: high-entropy server-side session signing/encryption secret (at least 32 random bytes). Do not use this as a database password.
- A reviewed authentication/session implementation, secure cookies, password hashing, email/phone verification and account recovery flows.
- An email and/or SMS provider, set in the hosting dashboard.

## Payment providers
- Paystack: `PAYSTACK_SECRET_KEY`; configure its webhook signature verification in the provider dashboard.
- Vendor subscriptions use Paystack for GH₵40 introductory, GH₵85 monthly and GH₵960 annual payments. Set `APP_URL` to the canonical HTTPS origin used for checkout callbacks (for example, `https://your-production-domain`) and keep `PAYSTACK_SECRET_KEY` server-only. Configure the Paystack webhook URL as `/api/payments/paystack/webhook`.
- Flutterwave: `FLW_SECRET_KEY` and `FLUTTERWAVE_SECRET_HASH`. Configure the webhook URL as `/api/payments/flutterwave/webhook` and set the webhook secret hash to the same value as `FLUTTERWAVE_SECRET_HASH`.
- Keep all provider secrets server-side. Configure live credentials only after merchant-account approval and end-to-end sandbox tests for both providers.
- Payment status comes from verified server-to-server provider responses/webhooks, never from a success query parameter on the client.

## Media
- Configure an object-storage bucket and CDN with private write access, file size/type limits, and generated object names.
- Do not expose storage credentials to the browser or trust a client-supplied image URL as proof of upload validation.

## Vendor subscription rollout
- Vendor plans are GH₵85 monthly or GH₵960 yearly, with an introductory GH₵40 per month for the first three paid months (each month paid separately), paid through Paystack. Newly approved vendors receive a 30-day trial starting when their first listing is approved. Existing approved vendors receive one shared 30-day transition window anchored once in `platform_settings.vendor_subscription_transition`.
- Before rollout, run `npm run vendor:transition:migrate` as a dry run and review the target database, eligible count, and transition dates. Only after explicit rollout approval, run `npm run vendor:transition:migrate -- --apply`. The legacy `vendor:trials:migrate` command remains as a compatibility alias but now applies the transition policy, not additional trials.
- Both trials and paid subscriptions receive a seven-day advance email reminder. Expiry has zero grace days: public listings are hidden at the period end and the cron deactivates listings; verified renewal is required to restore listings that were deactivated by expiry.
- Configure `/api/cron/expire-vendor-subscriptions` as an authenticated hourly scheduled request with `Authorization: Bearer $CRON_SECRET`. The server-side scheduler must keep `CRON_SECRET` private. The job initializes the one-time transition anchor if needed, sends deduplicated reminders, and expires subscriptions.
- Birthday wishes are scheduled daily at 08:00 UTC (08:00 Ghana time) by `.github/workflows/send-birthday-wishes.yml`. The job calls `/api/cron/send-birthday-wishes` with the same private `CRON_SECRET`; birthday SMS also requires `ARKESEL_API_KEY` and `ARKESEL_SENDER_ID`. Notifications are deduplicated by account and calendar year, and disabled/deleted/deletion-pending accounts are excluded.

## Hosting
1. Provision MongoDB and a production service.
2. Add environment variables through the hosting provider's secure settings.
3. Deploy from GitHub and verify `/api/health`.
4. Treat the health endpoint's "configured" flags as configuration hints only, not a live provider verification.
5. Configure custom domain, HTTPS, monitoring, alerting and backup restoration tests.

## Status
The current repository supports catalogue browsing, seller onboarding across all 16 Ghana regions, saved items, direct seller contact, vendor subscriptions and paid advertising. Buyer cart, checkout and purchase-payment initialization routes are removed; new marketplace sales are arranged directly between buyers and vendors. Historical order reads and payment reconciliation remain for existing records.

## Jobs & Careers configuration

Jobs & Careers reuses the storefront MongoDB connection, the existing Paystack credentials, the existing private R2-compatible object-storage settings, and the authenticated cron secret. Do not provision a separate Jobs database.

Set `KEJETIA_OFFICIAL_EMPLOYER_USER_ID` only after verifying the ObjectId of the dedicated official Kejetia employer account in the same storefront database. The official vacancy workflow fails closed if this setting is missing or the account does not exist. It is not a client setting and must never be supplied by a request payload.

The Jobs expiry workflow is defined in `.github/workflows/expire-jobs-careers.yml` and calls the authenticated `/api/cron/expire-jobs-careers` route. Configure the environment and scheduled workflow only through the approved release process; no production setting is changed by this PR.

Automatic recurring Jobs & Careers charges remain disabled until reusable Paystack authorization storage, consent, revocation, reconciliation and failure handling have been implemented and tested.
