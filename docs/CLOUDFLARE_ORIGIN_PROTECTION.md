# Cloudflare-to-Render origin protection

## Purpose

The production Render service is directly addressable at
`https://kejetia-market.onrender.com`. Cloudflare proxying for the public
custom domain does not, by itself, prevent clients from calling that Render
hostname directly. This setup uses a Cloudflare Worker to attach a shared
origin-verification secret and Next.js middleware to reject protected requests
that do not carry the secret. Old browser-page links to the direct Render
hostname are redirected to the public domain; direct API calls remain blocked.

**Do not enable the Render secret until the Worker is deployed and routed to
both public hostnames.** Do not merge or deploy this change until the rollout
has been explicitly approved and the configuration is ready.

## 1. Generate a secret

Generate at least 32 random bytes (64 hexadecimal characters), for example:

```sh
openssl rand -hex 32
```

Use the same value in Render and Cloudflare Worker Secrets. Never commit the
value, paste it into source control, or put it in a `NEXT_PUBLIC_*` variable.

## 2. Configure the Cloudflare Worker

Create a Worker using `cloudflare/kejetia-origin-proxy.js`.

Set these Worker variables/secrets:

- `ORIGIN_URL`: `https://kejetia-market.onrender.com`
- `ORIGIN_VERIFY_SECRET`: the generated secret, stored as a Worker secret

Attach routes for both:

- `kejetiaonlinemall.com/*`
- `www.kejetiaonlinemall.com/*`

Confirm both DNS records are proxied through Cloudflare and that the Worker
route is active. Keep the Render hostname as the upstream origin; do not point
the Worker back at the public custom domain, which would create a proxy loop.

## 3. Configure Render

Add `ORIGIN_VERIFY_SECRET` to the **production** `kejetia-market` web service
as a secret environment variable, using exactly the same value as the Worker.
Do not set it on unrelated services unless they are intentionally routed
through the same Worker.

The middleware fails closed for production application routes if the secret is
missing or shorter than 32 characters. The Render health-check endpoint
`/api/health`, Next.js static assets, and `/favicon.ico` are exempt. Keep
`/api/health` limited to non-sensitive liveness/readiness information; it
must not disclose secrets, credentials, or detailed configuration.

## 4. Authenticated scheduled jobs

GitHub Actions calls the five scheduled endpoints directly on
`https://kejetia-market.onrender.com/api/cron/...` rather than routing these
server-to-server calls through the public Cloudflare Worker. This avoids making
critical order, email, payout-eligibility, and account-cleanup jobs dependent on
the public proxy path.

The middleware bypass is limited to POST requests for these exact paths:

- `/api/cron/expire-unpaid-orders`
- `/api/cron/expire-vendor-subscriptions`
- `/api/cron/retry-order-emails`
- `/api/cron/auto-confirm-delivery`
- `/api/cron/purge-scheduled-account-deletions`

Every listed handler must validate the existing `CRON_SECRET` Bearer token
using a timing-safe comparison before any database work or side effects.
Requests without the token must receive HTTP 401. Do not broaden this to all
`/api/cron/*` paths without reviewing the authorization code of every handler.
Keep `CRON_SECRET` configured in both Render and GitHub Actions; never log or
commit its value.

The middleware never stores a specific PR preview URL in source. Its direct-preview
exception is derived from Render's `RENDER_EXTERNAL_HOSTNAME` value only when the
running web service identifies itself as a `kejetia-market-pr-<number>.onrender.com`
preview. The request Host header or Next.js URL hostname must match the configured Render hostname exactly.
Production's `kejetia-market.onrender.com` hostname does not qualify, so spoofing
a preview `Host` header alone cannot bypass origin verification. If Render's
service hostname is missing or does not identify a PR preview, the exception is
disabled and the origin verification secret is required as usual.

## 5. Validate before calling the rollout complete

After an explicitly approved deployment:

1. Load the home page and key account, product, cart, checkout, and payment
   flows through both public hostnames.
2. Confirm requests through Cloudflare reach the app normally.
3. Open a browser page such as `/super-admin/login` directly on
   `https://kejetia-market.onrender.com` without proxy headers; it should
   redirect to the same path on `https://kejetiaonlinemall.com`.
4. Request a protected API path directly on the Render hostname without the
   verification header; it should return HTTP 403.
5. Send a wrong verification header to the same protected API path; it should
   return HTTP 403.
6. Confirm an unauthenticated POST to a cron endpoint on the direct Render
   hostname returns HTTP 401, not a side effect.
7. Confirm `/api/health` still returns the expected health response for Render.
8. Confirm canonical redirects point to the public domain and review
   Worker/Render logs for upstream errors.
9. Run `npm test`, `npm run typecheck`, `npm run lint`, and `npm run build`.

A passing CI run validates repository checks, not the live Cloudflare route or
the direct-origin rejection test. Those require post-deployment verification.

## Operational notes

- Rotate the origin secret by updating the Worker and Render values in a
  coordinated change. Plan the order to avoid an outage; old and new values are
  not accepted simultaneously by this implementation.
- The health endpoint and public static files remain reachable on the Render
  hostname by design. Do not put private data in those responses or assets.
- This shared-secret control is defense in depth, not a substitute for
  application authentication, authorization, rate limits, or payment webhook
  signature verification.
