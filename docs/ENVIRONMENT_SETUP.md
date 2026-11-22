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
- Vendor subscriptions use Paystack for GH₵100 monthly payments. Set `APP_URL` to the canonical HTTPS origin used for checkout callbacks (for example, `https://your-production-domain`) and keep `PAYSTACK_SECRET_KEY` server-only. Configure the Paystack webhook URL as `/api/payments/paystack/webhook`.
- Flutterwave: `FLW_SECRET_KEY` and `FLUTTERWAVE_SECRET_HASH`. Configure the webhook URL as `/api/payments/flutterwave/webhook` and set the webhook secret hash to the same value as `FLUTTERWAVE_SECRET_HASH`.
- Keep all provider secrets server-side. Configure live credentials only after merchant-account approval and end-to-end sandbox tests for both providers.
- Payment status comes from verified server-to-server provider responses/webhooks, never from a success query parameter on the client.

## Media
- Configure an object-storage bucket and CDN with private write access, file size/type limits, and generated object names.
- Do not expose storage credentials to the browser or trust a client-supplied image URL as proof of upload validation.

## Vendor subscription rollout
- The approval flow starts a 30-day trial for newly approved vendors. The migration for existing approved vendors is dry-run by default: run `npm run vendor:trials:migrate` to review counts, then use `npm run vendor:trials:migrate -- --apply` only after confirming the target database and rollout date.
- Do not run the migration against production without a reviewed dry-run and explicit rollout approval. The script does not change existing paid subscriptions.
- Configure a scheduled authenticated request to `/api/cron/expire-vendor-subscriptions` with `Authorization: Bearer $CRON_SECRET`. The scheduler must use the server-side `CRON_SECRET`; never expose it to the browser. The job marks expired subscriptions and deactivates their active listings.

## Hosting
1. Provision MongoDB and a production service.
2. Add environment variables through the hosting provider's secure settings.
3. Deploy from GitHub and verify `/api/health`.
4. Treat the health endpoint's "configured" flags as configuration hints only, not a live provider verification.
5. Configure custom domain, HTTPS, monitoring, alerting and backup restoration tests.

## Status
The current repository includes initial read-only catalogue/health routes and protected placeholders that explicitly decline unimplemented cart/order/vendor writes. Authentication, vendor onboarding, persistent cart, order transitions and real payment processing are still required before live sales.
