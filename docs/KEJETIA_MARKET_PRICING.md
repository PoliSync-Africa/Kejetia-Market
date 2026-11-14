# Kejetia Market Pricing — Launch Schedule

## Uniform marketplace sales commission

- Platform commission: **3.7% (370 basis points)** on eligible merchandise value for every seller and product category for new orders.
- The commission is deducted from seller merchandise proceeds; it is not added as a separate buyer checkout fee.
- Product listings remain free. Optional promotions and advertising are charged separately under the schedules below.
- The commission is snapshotted on each order line at order creation. A future rate change applies only to new orders; do not rewrite existing order snapshots, payment totals, seller entitlements, or historical ledger entries.
- Refunds, cancellations, discounts, delivery charges, taxes, and payment-provider costs must follow explicit server-side accounting rules and must not be silently charged outside the disclosed commission.
- Review actual operating costs quarterly and maintain a separately tracked operating reserve. The 3.7% rate is gross commission revenue, not guaranteed net profit.


All prices are introductory planning prices in Ghana cedis (GHS), before applicable taxes. These prices are configurable and are not market-performance guarantees.

## Product Promotions (seller-owned active listings)

| Offer | Duration | Base price |
|---|---:|---:|
| Starter | 7 days | GH₵20 |
| Growth | 14 days | GH₵35 |
| Premium | 30 days | GH₵65 |
| Homepage feature add-on | 7 days | +GH₵30 |
| Category feature add-on | 7 days | +GH₵15 |
| Seller bundle | 5 products, 7 days | GH₵75 |

Performance options (enable only after validated event tracking is deployed):
- CPM: GH₵10 per 1,000 valid impressions.
- CPC: GH₵0.20 per valid click.
- Minimum performance campaign budget: GH₵50.
- Seller chooses CPM or CPC per campaign. No double charging for the same delivery event.

## Entity advertising

| Placement | Duration | Base price |
|---|---:|---:|
| Category banner | 7 days | GH₵150 |
| Homepage banner | 7 days | GH₵300 |
| Featured carousel | 7 days | GH₵500 |
| Multi-placement | 7 days | GH₵1,200 |
| Monthly brand campaign | 30 days | GH₵1,500 |
| Enterprise | Negotiated | Approved quote |

Performance rates: CPM GH₵10–30 per 1,000 valid impressions; CPC GH₵0.20–0.60 per valid click; minimum budget GH₵100. Fixed and performance charges can be combined only when explicitly itemized in an accepted contract.

## Campaign and billing rules

1. Advertisements require approved advertiser identity and approved creative.
2. Seller promotions can only reference products owned by that seller and in active status.
3. Campaigns activate only after required approval and verified payment.
4. Prices are quoted in GHS; taxes are added only according to the configured and professionally reviewed tax rules.
5. Introductory discount defaults to 20%, with ordinary discount cap 20%; larger discounts require super-admin approval.
6. Enforce a hard campaign spend cap, valid-event deduplication, payment reconciliation, and immutable billing ledger.
7. Existing campaign pricing is snapshotted at purchase; later price changes do not retroactively change paid campaigns.
8. No guarantee of views, clicks or sales. Refunds and credits follow a published delivery/cancellation policy.
9. Never enable CPM/CPC charging until event validation, fraud prevention, budget enforcement and reconciliation have been tested.
10. Every admin change records actor, timestamp, prior value and new value.

## Implementation status

This document is the launch pricing source of truth for implementation. It does not itself activate payment charging or create a live pricing control panel. Live pricing must be stored server-side, protected by admin authorization, validated server-side and tested before campaigns can be sold.
