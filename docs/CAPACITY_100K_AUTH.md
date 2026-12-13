# Kejetia Online Mall: 100,000-login capacity readiness

## Current position

Do not advertise 100,000 simultaneous logins as supported until a controlled load test passes. Concurrent login requests are much more expensive than 100,000 registered accounts: password verification consumes CPU, each request uses database capacity, and authentication protections must remain enabled.

The MongoDB pool is per Node.js process/instance. It is not a user limit. Pool capacity must be budgeted across every live instance and compared with the selected MongoDB Atlas tier's connection limits.

## Changes in this branch

- Makes MongoDB pool size configurable through `MONGODB_MAX_POOL_SIZE` (default 30, accepted range 1–100).
- Bounds connection establishment and request waiting with `maxConnecting`, `waitQueueTimeoutMS`, and `maxIdleTimeMS`.
- Adds unit coverage for valid, default, and invalid pool configuration.

These changes make pool behavior tunable; they do **not** by themselves prove that 100,000 concurrent logins will succeed.

## Required production-readiness work

1. Confirm Render's web-service instance type, autoscaling limits, region, and health-check behavior. Use a staging service with production-equivalent settings.
2. Confirm the MongoDB Atlas tier, connection limit, CPU, memory, IOPS, and network capacity. Estimate total connections as (maximum app instances × pool size), plus workers, cron jobs, and operational headroom. Keep below the database tier's safe connection budget; do not raise the pool setting blindly.
3. Confirm indexes for `users.email`, `users.phone`, `auth_rate_limits.key`, `auth_rate_limits.expiresAt`, and `auth_account_lockouts.key` exist before the test. Do not create or repair indexes during a production load test.
4. Run a distributed load test only against staging, with dedicated test accounts and a load generator that can sustain the planned arrival rate. The sign-in endpoint intentionally limits attempts by account identifier and source IP; the test must not disable or bypass those protections.
5. Test staged ramp-up (for example 100, 500, 1,000, 2,500, 5,000 concurrent clients), then progress only when latency, error rate, CPU, memory, and database metrics remain within budget. A 100,000-client test requires a distributed generator and a budget-approved test window; do not launch 100,000 virtual users from a developer laptop or against production.
6. Include valid sign-ins, invalid credentials, session checks, and burst/recovery phases. Use distinct approved test accounts and distributed source IPs so rate limits are tested realistically. Never include production user credentials in a test dataset.
7. Record p50/p95/p99 latency, successful sign-in rate, 429/5xx rates, app CPU/memory/restarts, MongoDB connections/CPU/latency, and event-loop saturation. Set acceptance targets before running; stop automatically if the error rate or resource thresholds are exceeded.
8. Verify autoscaling actually adds instances under load and that the database can sustain their combined connection pools. Also verify graceful behavior when the database or app reaches capacity.

## Rollout safety

- This branch does not change Render settings, database tier, production secrets, or production data.
- Do not merge or deploy until CI passes, the owner reviews the proposed changes, and a staging load test establishes the actual capacity.
- Keep login rate limits, account lockouts, MFA, and security-event logging enabled during all tests.
