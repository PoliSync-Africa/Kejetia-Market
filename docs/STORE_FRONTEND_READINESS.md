# Storefront professionalization

**Purpose:** Improve the public catalogue's core shopping journey using common marketplace conventions. This is an implementation record and acceptance checklist, not a claim that every marketplace feature is already available.

## Implemented in this change

- The catalogue API supports offset-based paging with a maximum page size of 60, a bounded offset, a stable secondary sort, and explicit `hasMore` / `nextOffset` metadata.
- The storefront loads 24 products per page and exposes a clear “Load more products” control when more eligible catalogue records exist.
- Submitting a normal search sends the query to the server instead of searching only the first in-memory product batch. Search covers product name, description, category, brand, SKU, and publicly published seller-store names.
- Category and seller-business-type selections refresh results through the catalogue API. Existing seller approval and active-listing filters remain server-side.
- The UI handles loading, empty, error, and load-more states. Changing a normal search/filter clears stale image-search results so two different search modes are not mixed.
- Listings without rating data appear as “New listing” rather than as artificial zero-star products.
- Removed a review form that only stored temporary component state and could not persist a review. The UI now states clearly when customer reviews are not available to display.
- The floating cart summary now shows an item count rather than estimating a monetary total from the currently loaded product page. The cart and checkout remain responsible for authoritative totals.

## Acceptance checks

- [ ] Search returns matching active listings only from currently approved sellers.
- [ ] Searching product name, description, brand, SKU, category, or a publicly published store name works against the full eligible catalogue.
- [ ] Page offsets do not repeat products under an unchanged catalogue and do not exceed the defined cap.
- [ ] Load-more remains usable with mouse, keyboard, touch, and screen readers, including loading and error feedback.
- [ ] Empty catalogue, no search matches, database outage, and last-page states are clear.
- [ ] Products without genuine ratings/reviews do not display a zero-star score or a fake review count.
- [ ] Layout remains usable on mobile, tablet, and desktop.
- [ ] Automated tests, type-check, lint, and production build pass before merge.
- [ ] Staging smoke tests verify search, pagination, cart, checkout, payment callback, order access, and unpaid-order expiry.

## Remaining marketplace work (separate follow-up phases)

1. **Product detail pages:** Create durable, shareable product URLs with SEO metadata, full galleries, variants, stock state, delivery information, seller profile, and recommendations. The current detail view is still a modal.
2. **Verified reviews:** Build a durable server-backed review model tied to completed/eligible orders, ownership checks, moderation, duplicate prevention, and persisted rating aggregates. Do not re-enable a review form that merely changes client state.
3. **Complete catalogue filters:** Move any remaining broad-catalogue filters (brand, price range, rating, availability, active deals) to validated server-side query parameters so they apply to all matching catalogue records, not only pages already loaded.
4. **Cart and checkout:** Keep guest checkout tracked in its separate draft PR until all required CI and staging checks pass. Do not claim guest checkout is live until that change is merged and deployed.
5. **Order confidence:** Verify order tracking, delivery status history, buyer notifications, returns/refunds, seller contact boundaries, and dispute flows against real persisted API state.
6. **Release quality:** Run responsive visual checks, keyboard/accessibility review, slow-network/error testing, image-performance checks, and a staging order lifecycle before any production release.

## Release safety

This change is intended for a draft PR. It does not alter production data, secrets, payment configuration, Cloudflare/Render settings, or user roles. It does not merge or deploy itself.
