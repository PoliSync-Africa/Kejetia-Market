# Kejetia Online Mall: capacity for 100,000 genuine users

## Goal and definition

The goal is to support a real user base of 100,000 genuine people without weakening authentication, authorization, privacy, fraud prevention, or availability protections. This is not automatically the same as 100,000 people logging in at exactly the same instant.

Capacity must be defined with business usage patterns:
- 100,000 registered users;
- expected daily/monthly active users;
- normal and peak concurrent sessions;
- peak sign-in and sign-up requests per second;
- browse/search/listing activity, account/session checks, and write operations;
- expected growth, campaign spikes, and abusive traffic.

Do not claim a target is supported until representative tests and production-like telemetry establish it.

## Current infrastructure finding

The connected Render production service currently uses the Free plan and one instance. The connected MongoDB Atlas cluster is on the FREE tier. This configuration has not been shown to support a 100,000-user production workload. A measured scaling plan and a suitably sized database tier are required before making a capacity claim.

## Changes in this branch

- Makes the MongoDB pool size configurable through `MONGODB_MAX_POOL_SIZE` (default remains 10 until Atlas capacity is confirmed; accepted range 1–100).
- Bounds connection establishment and pool waiting to reduce unbounded queueing during overload.
- Adds tests for pool configuration validation.
- Documents a safe capacity-planning and staging-test approach.

The pool is per application process; it is not a user limit. Raising it blindly may exhaust Atlas connections and worsen reliability. These code changes do not prove capacity for 100,000 users.

## Security must not be traded for capacity

- Keep password hashing and verification, MFA where configured, account lockouts, login rate limits, authorization checks, secure session/cookie settings, CSRF protections where applicable, input validation, audit/security logs, and abuse monitoring enabled.
- Do not bypass or disable rate limits, account lockouts, MFA, bot protections, or security logging to improve benchmark numbers.
- Do not use production users, passwords, session tokens, or personal data in load tests. Use synthetic, approved test accounts and test data.
- Ensure load-test traffic is authorized and clearly identifiable in monitoring; test against staging, not production.
- Apply rate limits across multiple application instances using a shared, atomic store where required. In-memory per-instance limits alone may be inconsistent when traffic is distributed.
- Protect login and OTP endpoints from brute force, credential stuffing, SMS/email abuse, and resource-exhaustion attacks while keeping legitimate-user experience reasonable.
- Use least-privilege service credentials, secret management, TLS, and database network access controls.

## Source-review blocker to resolve before a large load test

The current sign-in rate-limit helper performs rate-limit collection inspection and possible duplicate-key merging/index repair the first time it is called in each application process. That work can scan and mutate the collection on a live authentication request. Under a multi-instance rollout, this can add first-request latency and create index-repair contention. Do not use a large sign-in load test to hide this behavior or attempt an index migration during the test.

Before scaling out, move rate-limit index creation/repair and legacy duplicate cleanup into an explicit, controlled migration/preflight workflow. Verify the unique key index and expiry index before traffic is admitted, and ensure application instances do not independently perform collection-wide repair. Preserve the existing atomic rate-limit updates and keep rate limiting enabled. This must be implemented and tested as a separate code change before the capacity test is considered representative.

## Rate-limit migration workflow

1. Configure `MONGODB_URI` and optional `MONGODB_DB` for an isolated staging database only.
2. Run `npm run auth-rate-limits:migrate` for a read-only dry run.
3. Review duplicate-key and index findings. Resolve any unexpected index definition manually before applying.
4. To apply only to staging, pass `--apply --target staging --confirm-database <exact-staging-database-name>` to the script. Never point this command at production. The script rejects known/reserved databases and names that do not clearly identify staging/test.
5. Verify the unique key and expiry indexes, then test sign-in, failed sign-in, rate-limit reset/expiry, and multi-instance behavior in staging.
6. Keep production rollout blocked until an independently reviewed migration plan and owner approval exist. Do not use production credentials in local or load-test environments.

## Required capacity validation

1. Establish expected user behavior and peak traffic with product assumptions: active-user percentage, peak-to-average ratio, sign-in bursts, page/API mix, and campaign events.
2. Confirm Render instance sizing, maximum instances/autoscaling behavior, regional latency, health checks, and graceful shutdown.
3. Confirm Atlas tier limits and measure CPU, memory, connections, query latency, IOPS, and network. Budget total connections as (maximum app instances × pool size), plus workers and cron jobs, with headroom.
4. Verify query plans and required indexes before tests, including user lookup and auth rate-limit/lockout keys. Avoid index creation or repair during a load test.
5. Run representative staging tests with synthetic accounts: normal browsing, authenticated sessions, sign-ins, failed sign-ins, searches, listing reads, writes, and realistic spikes. Keep all security controls enabled.
6. Ramp traffic gradually. Start at low levels and increase only when latency, error rates, CPU, memory, event-loop delay, and database metrics remain within pre-agreed budgets. Use a distributed load generator for large tests.
7. Measure p50/p95/p99 latency, throughput, 429/4xx/5xx rates, sign-in success, application restarts, database connection utilization, and recovery after a burst.
8. Test graceful degradation and recovery when the database, application instances, email/SMS provider, or rate-limit store reaches capacity.
9. Repeat after significant authentication, database, infrastructure, or traffic-pattern changes. Review production telemetry and scale before known campaigns.

## Rollout safety

- No production settings, database tier, secrets, or production data are changed by this PR.
- Do not merge or deploy until CI passes, the owner approves any infrastructure spend, and staging results demonstrate the agreed workload.
- Keep all security and abuse protections enabled throughout testing.
