# Kejetia Online Mall — 100,000 Monthly Visitor Capacity Plan

## Objective

Prepare the marketplace to serve 100,000 monthly visitors reliably. This is a monthly traffic target, not a concurrency guarantee. Capacity must be demonstrated through measurements and load tests before it is described as achieved.

At 100,000 monthly visitors, average daily users are roughly 3,300, but actual load can be much spikier. Capacity tests must model page views per session, API requests per page, traffic bursts, and automated crawlers rather than treating monthly visitors as a direct requests-per-second estimate.

## Guardrails

- Preserve the open marketplace model: buyers contact vendors directly; do not add cart or checkout.
- Preserve vendor subscription eligibility, seller approval, private-account boundaries, and current response contracts.
- Do not alter production configuration or deploy without explicit approval.
- Avoid persistent caching of private or user-specific responses.
- Test in CI or an isolated staging environment, never by load testing production without an approved plan.

## Workstreams

1. **Baseline:** collect 7–28 days of request volume, p50/p95/p99 latency, 4xx/5xx rate, cold starts, CPU/memory and database connection/query metrics where available.
2. **Catalogue and search:** inspect query plans and indexes for the public listing, filters, sorting, counts, and homepage SEO product lookups. Avoid unbounded profile/product reads and verify pagination remains bounded. Preserve active subscription and approved vendor checks exactly.
3. **Caching:** inventory routes by cache safety. Cache only public, non-personalized content with an explicit freshness/invalidation policy; keep account, vendor and administrative responses private/no-store.
4. **Media:** preserve the existing source-CDN/R2 delivery strategy and responsive sizing; verify image payload sizes and rendering on mobile. Measure real Lighthouse/PageSpeed results before claiming gains.
5. **Database:** review existing indexes against actual explain plans, MongoDB pool saturation, slow queries and connection failures. Create indexes only with measured evidence and a safe migration/rollback plan.
6. **Resilience and abuse:** verify rate limits, timeouts, request validation and graceful 503 handling; distinguish crawler bursts from human demand.
7. **Load test:** use a synthetic, non-production environment and ramp through 1x, 2x and 3x the target peak traffic, then test a short burst. Record response percentiles, error rates, saturation, and recovery. Define acceptable thresholds before running the test.
8. **Scale:** tune Render instance sizing and MongoDB capacity based on measurements, then repeat the same test to validate the change.

## Exit criteria

- No unexpected authorization or subscription-policy regressions.
- Type-check, lint, production build, repository tests and relevant integration tests pass.
- A repeatable load-test report includes test configuration, peak requests/second, p50/p95/p99 latency, 5xx rate, and database saturation.
- No claim of capacity readiness until the agreed thresholds are met and results are attached.
- Production change is merged and released only after explicit approval.

## Current known state

The repository already uses a shared MongoDB client with a 10-connection maximum pool per app process, and the product API performs catalogue filtering and aggregation work. These settings alone do not establish capacity: total connections scale with the number of app instances, and the relevant product query plans and traffic profile still need measurement.

The current marketplace image component bypasses Next.js optimisation for remote images and applies bounded Unsplash transformations at the source CDN. Existing regression coverage can help preserve this behavior, but it does not establish a PageSpeed score or server capacity.

## Findings to record during the engineering pass

- Current Render instance type/count and deployment configuration (read-only inspection).
- MongoDB Atlas tier/limits, indexes, slow query data and connection metrics (read-only inspection).
- Most expensive public page/API paths based on traffic and database profile.
- Load-test environment, synthetic data volume, exact command/configuration and resulting metrics.
- Any code fix as a focused PR with regression tests and rollback notes.
