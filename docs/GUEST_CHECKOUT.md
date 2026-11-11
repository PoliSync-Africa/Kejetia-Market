# Guest checkout

## Product behavior

Guest checkout is an anonymous purchase flow, not a permanent or fake user account. Visitors can browse products and keep their cart in local browser storage. They can check out without creating a password or profile.

Guest checkout still requires a valid email for Paystack and order-access email, plus a recipient name, Ghana mobile number, and delivery address. The email link grants order access without creating an account. Visitors can create an account later, but guest orders are not silently attached to a new account.

## Security controls

- A random 256-bit guest session is issued in an HttpOnly, SameSite=Lax cookie; production uses Secure cookies. Only a SHA-256 hash is stored with each guest order.
- Guest orders store a hash of a separate random order-access token. The token is emailed in the URL fragment, exchanged for an order-scoped HttpOnly cookie, and never returned in API JSON.
- Guest order summaries and Paystack initialization/verification require either the matching guest-session cookie or the order-scoped access cookie. Order IDs alone do not authorize access.
- Prices, active promotions, stock, commission, and shipping totals are calculated on the server from current product records. Client-supplied prices are ignored.
- Order creation atomically reserves stock, limits unpaid guest orders per session, and uses the existing unpaid-order expiry and reconciliation behavior.
- Guest checkout is rate-limited by guest session and trusted client IP. It does not store a password or create a `users` record.
- Guest session and order access expire after 30 days. Existing-account order history remains account-only.

## Operational considerations

- Configure `BREVO_API_KEY`, a verified `BREVO_SENDER_EMAIL`, and `NEXT_PUBLIC_APP_URL` so guest order-access links can be delivered reliably. If email delivery fails, the order is not rolled back after inventory is reserved; the current browser session can still review it.
- Guest orders are available from the current browser session or email access link. They do not appear in a permanent account's order history unless a separate, explicit order-claim workflow is built and audited.
- The unpaid-order expiry job restores reserved inventory. Guest orders do not create in-app notifications because they have no user account.
- Guest checkout does not bypass Paystack's verified-reference, exact amount/currency, or payment-status checks.
- Do not store card numbers or bank credentials in Kejetia Market. Paystack hosts payment entry.

## Recommended rollout checks

Before release, test in a staging environment: successful guest purchase; invalid/expired product; insufficient stock; invalid and expired access links; tampered order ID; Paystack callback in the same browser; opening the email link on another device; unpaid guest-order expiry and inventory restoration; rate-limit behavior; and an email-provider outage. Verify a guest cannot access another guest's order by changing only the order ID.
