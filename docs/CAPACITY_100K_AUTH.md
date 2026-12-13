# Kejetia Online Mall — 100,000-user capacity readiness

## What the target means

“100,000 users” is not a single load profile. Before accepting a capacity claim, define whether the target means registered accounts, active sessions, concurrent browsing, or simultaneous login attempts. These have materially different resource costs. Record expected peak requests per second, login bursts, browse/search/listing reads, writes, campaign spikes, and abusive traffic.

Do not claim 100,000 concurrent users are supported until representative staging tests and production-like telemetry establish that result.

## Current constraints

The latest connected Render inspection found the production service on the Free plan with one configured instance and the connected MongoDB Atlas cluster on the Free tier. That setup has not been demonstrated to support a 100,000-user workload. Current production capacity metrics were not sufficient to establish a measured baseline.

## Application connection-pool configuration

The application supports `MONGODB_MAX_POOL_SIZE`, defaulting to 10 and accepting integer values from 1 to 100. Pool settings are per application process, not per user. Increasing the pool blindly can exhaust the database's connection limit and make reliability worse.

Budget total possible database connections as:

`maximum application instances × pool size + workers + scheduled jobs + operational headroom`

Keep the conservative default until the actual Atlas tier, Render instance count, and measured connection utilization justify a change. The pool wait timeout applies backpressure under saturation; observe timeout rates and latency before tuning it.

## Authentication and security requirements

Keep password verification, MFA where configured, account lockouts, identifier and trusted-IP rate limits, authorization checks, secure cookies, session revocation, validation, security events, and abuse monitoring enabled. Never weaken these controls to improve benchmark numbers.

The existing authentication rate-limit helper still performs index inspection and may repair legacy index state on its first use per process. This capacity-configuration change does not remove that behavior. Before large-scale authentication testing or multi-instance rollout, separately review and implement a controlled index-preflight/migration process, verify the required unique and expiry indexes in an isolated staging database, and obtain explicit owner approval before any production data or index migration. Do not run a collection-wide cleanup or index migration during a load test.

## Staging validation plan

1. Use a dedicated staging deployment and isolated staging database with synthetic, disposable accounts. Never use production credentials, sessions, or personal data.
2. Verify required query plans and indexes before the test, including user lookup, session lookup, lockout, and authentication rate-limit keys.
3. Start with 100–1,000 virtual users and increase gradually only when latency, errors, memory, CPU, event-loop delay, and database connection utilization remain within agreed budgets.
4. Exercise browsing, search, listing reads, authenticated session checks, sign-in success/failure, writes, and realistic spikes. Keep security controls enabled.
5. Use a distributed load generator for very large tests. A single developer machine is not evidence of 100,000-user capacity.
6. Record throughput, p50/p95/p99 latency, 429/4xx/5xx rates, sign-in success, restarts, database CPU, connections, query latency, and recovery after a burst.
7. Validate graceful degradation when the app or database reaches capacity and confirm that legitimate traffic recovers after the burst.
8. Repeat after material authentication, database, infrastructure, or traffic-pattern changes.

## Rollout gates

- No production settings, database tier, secrets, indexes, or production data are changed by this code change.
- Do not increase infrastructure spend without explicit approval.
- Do not claim 100,000-user readiness until the agreed staging workload passes and metrics are reviewed.
- Do not merge or deploy changes that alter production authentication-index behavior until migration safety, CI, and owner approval are established.
