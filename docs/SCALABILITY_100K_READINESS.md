# Kejetia Online Mall — 100,000-user scalability readiness

## Current verified baseline

The Render service inspection on 2026-12-13 reported the production `kejetia-market`
web service on the **Free** plan with **one configured instance**, in Frankfurt.
This is not evidence that the application can sustain 100,000 concurrent users.
Render's recent metrics query did not return usable HTTP request/latency series, so
there is no measured production capacity baseline yet.

## Workload definitions

Do not treat these as interchangeable:

- **100,000 registered accounts**: stored account count.
- **100,000 concurrent authenticated sessions**: active sessions making intermittent requests.
- **100,000 concurrent login attempts**: a login burst, which is much more expensive because
  each request performs account lookup, rate-limit writes, password verification, lockout
  checks, session creation, and security-event recording.

The acceptance target must state both the peak login rate and the ongoing request rate after login.

## Code improvements in this change

- Standard sign-in rate-limit counters use a single atomic `findOneAndUpdate` round trip
  instead of a write followed by a separate read.
- Identifier and trusted-network rate limits are checked concurrently; both limits remain
  enforced and the response is still denied if either is exceeded.
- Session activity timestamps are refreshed at most once every five minutes per session,
  instead of issuing a database write for every authenticated request. Authentication,
  expiry, account suspension, role validation, MFA checks, and session revocation remain
  enforced.

These reduce avoidable database work; they do **not** establish 100,000-user capacity on their own.

## Load-test safety and execution

The k6 scenario in `tests/load/kejetia-auth-load.js` is for a **dedicated staging environment only**.
It requires a separate JSON file of disposable, unique staging accounts. Never put credentials
in Git. Each virtual user signs in once, then checks the authenticated session endpoint.

Example:

```sh
BASE_URL=https://YOUR-DEDICATED-STAGING-HOST \
AUTH_USERS_FILE=./tests/load/auth-users.json \
TARGET_VUS=1000 \
k6 run tests/load/kejetia-auth-load.js
```

The script refuses known production hostnames and requires the explicit
`ALLOW_EXTREME_LOAD_TEST=YES` flag above 10,000 virtual users. That flag is not a capacity
guarantee. A 100,000-VU run requires a distributed load generator with enough CPU, memory,
network capacity, and uniquely seeded accounts. Never run it from a single developer laptop
or against production.

Important test constraints:

- The application's normal per-identifier and per-IP throttles remain active. The current
  policy permits 10 identifier attempts and 30 attempts per trusted client IP per 15 minutes.
  A single-source load test will intentionally be rate-limited; do not disable or bypass these
  protections on production. For representative staging testing, use a controlled distributed
  load-generator design and have the test source identities reviewed first.
- Seed enough dedicated accounts for the configured VU count. The accounts should have no MFA
  enabled unless the script is extended to test MFA explicitly.
- Start with 100–1,000 VUs; increase gradually only after inspecting errors, latency, CPU,
  memory, MongoDB connections, database CPU, and rate-limit responses.
- Abort if staging errors spike, latency exceeds the agreed SLO, database connections approach
  the Atlas limit, or the test affects unrelated services.
- Run a separate sustained-session test and browse/search/catalogue workloads; this script is
  not a substitute for testing the full marketplace.

## Infrastructure work required before claiming 100,000-user readiness

1. Select a paid Render plan and instance count based on measured CPU/memory and latency.
   The current Free single-instance configuration is not a verified high-concurrency setup.
2. Confirm MongoDB Atlas tier, connection limits, indexes for sign-in/session lookups, database
   CPU, and pool sizing across all app instances. The current Node MongoDB client config uses
   `maxPoolSize: 10` per process; do not increase it blindly because the total pool grows with
   every application instance.
3. Confirm Cloudflare CDN/WAF/rate-limit configuration, especially that public static assets and
   cacheable public pages avoid the app origin where safe, while authentication and private data
   remain uncacheable.
4. Add dashboards/alerts for HTTP p95/p99 latency, 4xx/5xx rates, CPU, memory, instance count,
   MongoDB connections, pool wait time, and authentication failures.
5. Run staged tests at increasing levels, document results, tune, and repeat. Only then approve
   production plan changes and rollout.

## Initial acceptance gates (to be agreed before the formal run)

- Login success rate: at least 99% for valid test credentials, excluding deliberate throttling.
- HTTP error rate: below 1% during the planned load.
- Login p95: below 1 second; p99 below 2.5 seconds, measured from the load generator.
- No database connection exhaustion, unbounded queue growth, or memory leak during a 30-minute
  sustained-session test.
- No cross-account/session leakage, bypass of rate limits, or weakened authentication controls.
- Recovery after the load drops, with normal error rate and latency restored.

These are proposed starting SLOs, not claims about current performance. Adjust them to business
requirements and measured network conditions before final acceptance.
