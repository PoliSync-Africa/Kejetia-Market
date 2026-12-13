# Kejetia Market: Order, Payment and Delivery Tracking

## Order lifecycle

1. **Order created** — save an immutable price snapshot, buyer/shipping details, item quantities, seller IDs, total, and a unique order ID. State: `pending_payment`.
2. **Legacy payment pending (historical records only)** — this state applies only to older platform-managed transactions with a provider reference. New marketplace buyers contact vendors and arrange payment and delivery directly outside Kejetia.
3. **Payment verified** — only a server-to-server signed provider webhook or server-side provider verification can transition payment to `paid`. Match the provider reference, order ID, amount, and currency. Process each provider event idempotently and log it.
4. **Pending delivery** — seller prepares the paid order; buyer sees “Seller preparing your order”.
5. **Handed to driver** — seller records driver's full name, phone, vehicle registration, and expected delivery time. Buyer sees “Handed to driver / In transit” and the driver/car details.
6. **Delivered** — seller records delivery completion for their shipment. The buyer may confirm individual product lines whose seller has recorded delivery; another seller's undelivered items do not block those confirmations.
7. **Item-level payout eligibility** — each order line stores its gross merchandise amount, zero new-sale platform commission, net proceeds, delivery state, and payout status. Historical orders retain their saved commission snapshots. Confirming an item changes only that item's allocation to `eligible_pending_settlement`; eligibility is not a transfer.
8. **48-hour seller reconciliation** — each seller allocation remains held while the buyer confirmation window runs. After 48 hours from the seller's recorded delivery timestamp, the seller may request reconciliation for their own unconfirmed item allocations. Requests require a reason and may include evidence; active order-level disputes block parallel requests. Requests enter `pending_manual_review` and never release funds automatically. A Super Admin must review and decide the next action.
9. **Cancelled / refunded** — allowed only through server-side rules; restore inventory once, and keep payment/refund records for audit.

## Delivery status contract

- `pending_delivery`: seller has not handed the parcel to a driver.
- `handed_to_driver`: driver details are required and the order is in transit.
- `delivered`: final state; cannot regress to an earlier state.

Every status change appends a timestamped `deliveryHistory` event and updates `deliveryTracking`. Buyer access is limited to their own orders. Sellers can update only orders containing their own products. Delivery changes are blocked until payment is verified.

## Super Admin delivery tracking records

The Super Admin delivery workspace is available at `/super-admin/delivery-tracking` and requires a recent MFA-verified Super Admin session. Its API is read-only and paginated. It consolidates the order-level `deliveryTracking` summary, seller-specific `sellerDeliveryTracking` records, and timestamped `deliveryHistory` events without rewriting existing order records.

Super Admin operators can search by order reference, seller/item text, driver details, vehicle, tracking notes, delivery destination and recorded payment reference. Filters distinguish orders with no tracking record, awaiting handover, in transit, delivered shipments and records needing investigation. The workspace highlights delivery activity on unpaid orders, delivery activity after cancellation/refund, and disputed orders. These flags are investigation cues, not automatic findings of fraud.

Recipient contact/address details and driver contact details are displayed only in the recent-MFA-protected Super Admin view. Delivery records are intentionally view-only in this workspace so operators cannot silently fabricate or overwrite seller-reported tracking events. A delivered seller status remains a seller-reported event and is not equivalent to buyer confirmation or independent proof of receipt.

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

The seller tracking endpoint supports the three delivery states, checks seller ownership, requires driver details for handover/delivery, blocks dispatch until payment is marked verified, and appends history events. Verified payment now records item-level allocations in addition to seller-level totals. The buyer delivery-confirmation API accepts selected product IDs and only makes the selected delivered items' allocations eligible for controlled settlement; it no longer requires every seller in the order to have delivered. The seller reconciliation API accepts item IDs, a reason, and optional evidence, checks seller ownership and verified payment, requires a valid delivered timestamp older than 48 hours, blocks active order-level disputes, and prevents duplicate active requests. It stores requests in `reconciliationRequests` with `pending_manual_review`; payout remains held and no transfer is initiated. Requests are recorded per item, but delivery timestamps are currently seller-shipment-level, so items from one seller share that seller's delivery timestamp.

**Important:** this is not proof that live provider webhook synchronization or automatic SMS/email/push notifications are fully configured. Those require the active payment provider's verified webhook and notification provider configuration. Before launch, test webhook signature verification, duplicate events, mismatched amount/currency, failed payment, refund, and end-to-end buyer/seller notifications.

## In-app order notifications

- A buyer notification is created only after a verified payment update changes the order to paid. Each seller with products in that order receives a paid-order notification; both state that seller allocations remain held pending delivery confirmation and controlled settlement.
- When a seller updates shipment tracking, the buyer receives an in-app delivery update. A seller's `delivered` tracking state is a seller-reported event, not buyer confirmation.
- When the buyer confirms selected item allocations, the relevant sellers receive an in-app receipt-confirmation notification. Eligibility is not a payout transfer.
- When an eligible seller submits a reconciliation request after the 48-hour confirmation window, the seller receives an acknowledgement and active Super Admin accounts are notified for manual review. The request does not approve or release funds.
- Notifications are stored in the `notifications` collection and retrieved through the authenticated `GET /api/notifications` endpoint. The endpoint returns up to 100 newest notifications and an unread count.
- Notifications are in-app only; this change does not send email or SMS. Notification writes are best-effort and do not roll back a verified payment or delivery update.

## MongoDB transaction deployment requirement

The Super Admin reconciliation decision API records the decision and its audit-log entry in a MongoDB transaction so they commit together. MongoDB transactions require a replica set or sharded cluster; a standalone MongoDB server does not support this workflow. Before enabling reconciliation decisions in production, confirm that the configured `MONGODB_URI` connects to a replica set or sharded cluster and that the database user has the required permissions. If a transaction cannot commit, the API must fail closed: do not treat the decision as saved, and do not initiate a payout. Tests and deployment verification are still required before production use.
