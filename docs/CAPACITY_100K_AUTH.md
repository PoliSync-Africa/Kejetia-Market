# Kejetia Online Mall: 100,000-login capacity readiness

## Current infrastructure finding

The current Render production web service is on the Free plan with one instance, and the connected MongoDB Atlas cluster is a FREE cluster. This configuration must not be assumed capable of 100,000 simultaneous login requests. It has no demonstrated capacity for that burst, and no representative 100k load test has been run.

Concurrent login requests are much more expensive than 100,000 registered or already-signed-in users: password verification consumes CPU, each request uses database capacity, and authentication protections must remain enabled.

## Changes in this branch

- Makes MongoDB pool size configurable through `MONGODB_MAX_POOL_SIZE` (default remains 10, accepted range 1–100).
- Bounds connection establishment and request waiting with `maxConnecting`, `waitQueueTimeoutMS`, and `maxIdleTimeMS`.
- Adds unit coverage for valid, default, and invalid pool configuration.

The default remains 10 because the database tier's safe connection budget is not known; increasing it blindly could worsen connection exhaustion. These changes make pool behavior tunable; they do **not** by themselves prove that 100,000 concurrent logins will succeed.

## Required production-readiness work

1. Select a paid Render web-service plan and a scaling strategy that can run enough instances; configure and verify autoscaling or a planned instance count. The current Free plan has one instance.
2. Upgrade MongoDB Atlas from the FREE cluster to a tier sized from measured throughput and connection requirements. The current FREE cluster is not a validated target for a 100k concurrent login burst.
3. Confirm actual Render instance limits, Atlas connection limits, CPU, memory, IOPS, network capacity, and region latency. Estimate total connections as (maximum app instances × pool size), plus workers, cron jobs, and operational headroom. Keep below the database tier's safe connection budget; do not raise the pool setting blindly.
4. Confirm indexes for `users.email`, `users.phone`, `auth_rate_limits.key`, `auth_rate_limits.expiresAt`, and `auth_account_lockouts.key` exist before testing. Do not create or repair indexes during a production load test.
5. Run a distributed load test only against staging, with dedicated test accounts and a load generator that can sustain the planned arrival rate. The sign-in endpoint intentionally limits attempts by account identifier and source IP; the test must not disable or bypass those protections.
6. Test staged ramp-up (for example 100, 500, 1,000, 2,500, 5,000 concurrent clients), then progress only when latency, error rate, CPU, memory, and database metrics remain within budget. A 100,000-client test requires a distributed generator and a budget-approved test window; do not launch 100,000 virtual users from a developer laptop or against production.
7. Include valid sign-ins, invalid credentials, session checks, and burst/recovery phases. Use distinct approved test accounts and distributed source IPs so rate limits are tested realistically. Never include production user credentials in a test dataset.
8. Record p50/p95/p99 latency, successful sign-in rate, 429/5xx rates, app CPU/memory/restarts, MongoDB connections/CPU/latency, and event-loop saturation. Set acceptance targets before running; stop automatically if the error rate or resource thresholds are exceeded.

## Rollout safety

- This branch does not change Render settings, database tier, production secrets, or production data.
- Do not merge or deploy until CI passes, the owner approves any infrastructure spend, and a staging load test establishes actual capacity.
- Keep login rate limits, account lockouts, MFA, and security-event logging enabled during all tests.
