# Kejetia Market: Order, Payment and Delivery Tracking

## Order lifecycle

1. **Order created** — save an immutable price snapshot, buyer/shipping details, item quantities, seller IDs, total, and a unique order ID. State: `pending_payment`.
2. **Payment pending** — checkout is initiated with a provider reference. Do not dispatch, notify sellers to fulfil, or label the order paid at this point.
3. **Payment verified** — only a server-to-server signed provider webhook or server-side provider verification can transition payment to `paid`. Match the provider reference, order ID, amount, and currency. Process each provider event idempotently and log it.
4. **Pending delivery** — seller prepares the paid order; buyer sees “Seller preparing your order”.
5. **Handed to driver** — seller records driver's full name, phone, vehicle registration, and expected delivery time. Buyer sees “Handed to driver / In transit” and the driver/car details.
6. **Delivered** — seller records delivery completion for their shipment. The buyer may confirm individual product lines whose seller has recorded delivery; another seller's undelivered items do not block those confirmations.
7. **Item-level payout eligibility** — each order line stores its own gross merchandise amount, 3.7% seller commission, net proceeds, delivery state, and payout status. Confirming an item changes only that item's allocation to `eligible_pending_settlement`; eligibility is not a transfer.
8. **Buyer confirmation and disputes** — active order-level disputes block item payout eligibility. Item-level disputes and the 72-hour reconciliation workflow are a later implementation stage and must be completed before launch.
9. **Cancelled / refunded** — allowed only through server-side rules; restore inventory once, and keep payment/refund records for audit.

## Delivery status contract

- `pending_delivery`: seller has not handed the parcel to a driver.
- `handed_to_driver`: driver details are required and the order is in transit.
- `delivered`: final state; cannot regress to an earlier state.

Every status change appends a timestamped `deliveryHistory` event and updates `deliveryTracking`. Buyer access is limited to their own orders. Sellers can update only orders containing their own products. Delivery changes are blocked until payment is verified.

## Payment synchronization safeguards

- Keep payment state separate from fulfilment state: `payment.status` and `order.status` are not interchangeable.
- Never accept a browser redirect or client-provided “paid” flag as proof of payment.
- Verify webhook signatures using the provider's secret, then verify amount, currency, and provider reference.
- Store provider event IDs / references with a unique index so retries do not double-credit or double-confirm.
- Use conditional updates so only an unpaid order can be marked paid once.
- Reconcile pending payments against the provider periodically; do not mark failed just because a browser closed.
- Notify the buyer and seller only after verified payment. Notify the buyer after driver handover and again after delivery.
- Keep an audit trail for payment, delivery, cancellation, and refund transitions.

## Current repository implementation

The seller tracking endpoint supports the three delivery states, checks seller ownership, requires driver details for handover/delivery, blocks dispatch until payment is marked verified, and appends history events. Verified payment now records item-level allocations in addition to seller-level totals. The buyer delivery-confirmation API accepts selected product IDs and only makes the selected delivered items' allocations eligible for controlled settlement; it no longer requires every seller in the order to have delivered. This endpoint requires a matching item-level allocation and does not initiate a transfer.

**Important:** this is not proof that live provider webhook synchronization or automatic SMS/email/push notifications are fully configured. Those require the active payment provider's verified webhook and notification provider configuration. Before launch, test webhook signature verification, duplicate events, mismatched amount/currency, failed payment, refund, and end-to-end buyer/seller notifications.
