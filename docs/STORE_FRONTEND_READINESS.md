# Storefront professionalization

**Purpose:** Improve the public catalogue's core shopping journey using common marketplace conventions. This is an implementation record and acceptance checklist, not a claim that every marketplace feature is already available.

## Implemented in this change

- The catalogue API supports offset-based paging with a maximum page size of 60, a bounded offset, a stable secondary sort, and explicit `hasMore` / `nextOffset` metadata.
- The storefront loads 24 products per page and exposes a clear “Load more products” control when more eligible catalogue records exist.
- Submitting a normal search sends the query to the server instead of searching only the first in-memory product batch. Search covers product name, description, category, brand, SKU, and publicly published seller-store names.
- Category, seller-business-type, brand, effective-price range, minimum rating, stock availability, deal-only, and sort selections are validated and applied by the catalogue API before pagination. Existing seller approval and active-listing filters remain server-side.
- Brand choices and total matching result counts come from the complete eligible query, not only products in the first loaded page. Effective prices use active promotions before price filtering and ordering.
- The explicit public-product allowlist includes SKU for search and a server-derived seller business type; store names remain searchable and visible only when the seller has opted into publication.
- The UI handles loading, empty, error, and load-more states. Changing a normal search/filter clears stale image-search results so two different search modes are not mixed.
- The public catalogue never synthesizes demo products: when no eligible real listings exist it returns an empty database-backed result, and database outages return an explicit unavailable response.
- Listings without rating data appear as “New listing” rather than as artificial zero-star products.
- Removed a review form that only stored temporary component state and could not persist a review. The UI now states clearly when customer reviews are not available to display.
- The active storefront uses seller contact links for new marketplace purchases; saved items are managed through the wishlist rather than a purchase cart.

## Acceptance checks

- [x] Search returns matching active listings only from currently approved sellers.
- [x] No demo or placeholder product records are exposed by the public catalogue API.
- [x] Searching product name, description, brand, SKU, category, or a publicly published store name works against the full eligible catalogue.
- [x] Page offsets are deterministic with stable ordering, and the API stops offering more pages at its defined cap.
- [x] Brand, effective price, minimum rating, stock availability, deal-only, and sort filters are applied to the full eligible result set before pagination.
- [x] The displayed brand choices and total count are not limited to the first loaded page.
- [ ] Load-more remains usable with mouse, keyboard, touch, and screen readers, including loading and error feedback.
- [ ] Empty catalogue, no search matches, database outage, and last-page states are clear.
- [ ] Products without genuine ratings/reviews do not display a zero-star score or a fake review count.
- [ ] Layout remains usable on mobile, tablet, and desktop.
- [ ] Automated tests, type-check, lint, and production build pass before merge.
- [ ] Staging smoke tests verify search, pagination, wishlist persistence, seller contact details, historical order access, and legacy payment/order handling where applicable.

## Remaining marketplace work (separate follow-up phases)

1. **Product detail pages:** Create durable, shareable product URLs with SEO metadata, full galleries, variants, stock state, delivery information, seller profile, and recommendations. The current detail view is still a modal.
2. **Verified reviews:** Build a durable server-backed review model tied to completed/eligible orders, ownership checks, moderation, duplicate prevention, and persisted rating aggregates. Do not re-enable a review form that merely changes client state.
3. **Remaining catalogue improvements:** Consider cursor-based pagination and database indexes for high-volume catalogues after measuring production query performance; the current offset API is bounded at 10,000 and uses server-side filtering before pagination.
4. **Open-marketplace buyer journey:** New buyers browse listings and contact sellers directly to arrange payment and delivery. Do not re-enable cart, buyer checkout or new platform-managed purchase orders without an explicitly approved product-direction change. Preserve historical orders and financial records.
5. **Order confidence:** Verify order tracking, delivery status history, buyer notifications, returns/refunds, seller contact boundaries, and dispute flows against real persisted API state.
6. **Release quality:** Run responsive visual checks, keyboard/accessibility review, slow-network/error testing, image-performance checks, and a staging order lifecycle before any production release.

## Release safety

The catalogue-filter changes are delivered through a reviewed pull request; they must pass CI and be approved before release. They do not alter production data, secrets, payment configuration, Cloudflare/Render settings, or user roles.
