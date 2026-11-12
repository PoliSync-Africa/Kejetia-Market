# Guest checkout

## Product behavior

Guest checkout is an anonymous purchase flow, not a permanent or fake user account. Visitors can browse products and keep their cart in local browser storage. They can check out without creating a password or profile.

Guest checkout requires a syntactically valid email for Paystack and order-access email, plus a recipient name, Ghana mobile number, and delivery address. **Ordinary guest checkout does not require OTP verification.** The email link grants access to the order without creating an account. Visitors can create an account later, but guest orders are not silently attached to a new account.

## Guest verification policy

- Do not require an OTP to browse, add products to the cart, enter checkout, or place an ordinary guest order.
- Validate email syntax at checkout, then email a cryptographically random, expiring order-access link. The link is used for later order access; it is not an OTP and must not be described as one-time-code verification.
- Do not claim that a supplied phone number is verified merely because it was entered. Phone OTP is not part of the default guest-checkout flow.
- Only introduce step-up OTP after explicit, reviewable risk triggers are defined (for example, sustained checkout abuse or anomalous order velocity). IP address or order value alone should not automatically establish fraud. A step-up flow must use a configured provider and include short code expiry, strict attempt limits, rate limits, replay prevention, and security logging before it is enabled.
- The current guest flow uses rate limits and order-ownership checks; **risk-triggered OTP is not enabled by this change**. Do not add a checkout-blocking OTP requirement until its trigger rules and provider are implemented and tested.

## Security controls

- A random 256-bit guest session is issued in an HttpOnly, SameSite=Lax cookie; production uses Secure cookies. Only a SHA-256 hash is stored with each guest order.
- Guest orders store a hash of a separate random order-access token. The token is emailed in the URL fragment, exchanged for an order-scoped HttpOnly cookie, and never returned in API JSON.
- Guest order summaries and Paystack initialization/verification require either the matching guest-session cookie or the order-scoped access cookie. Order IDs alone do not authorize access.
- Prices, active promotions, stock, commission, and shipping totals are calculated on the server from current product records. Client-supplied prices are ignored.
- Order creation atomically reserves stock, limits unpaid guest orders per session, and uses the existing unpaid-order expiry and reconciliation behavior.
- Guest checkout is rate-limited by guest session and trusted client IP. It does not store a password or create a `users` record.
- Guest session and order access expire after 30 days. Existing-account order history remains account-only.

## Payment verification

- The browser return/callback is not proof of payment. The server must verify the transaction with Paystack using the secret key, then compare the successful status, transaction reference, exact amount in subunits, and currency against the stored order before marking it paid.
- A payment mismatch, unverified response, or late payment after order expiry must not trigger fulfilment; the existing reconciliation path handles mismatches and late payments.
- Do not store card numbers or bank credentials in Kejetia Market. Paystack hosts payment entry.

## Operational considerations

- Configure `BREVO_API_KEY`, a verified `BREVO_SENDER_EMAIL`, and `NEXT_PUBLIC_APP_URL` so guest order-access links can be delivered reliably. If email delivery fails, the order is not rolled back after inventory is reserved; the current guest browser session can still review it. Surface email-delivery status clearly and verify the configuration before launch.
- Guest orders are available from the current browser session or email access link. They do not appear in a permanent account's order history unless a separate, explicit order-claim workflow is built and audited.
- The unpaid-order expiry job restores reserved inventory. Guest orders do not create in-app notifications because they have no user account.
- Guest checkout does not bypass Paystack's verified-reference, exact amount/currency, or payment-status checks.

## Recommended rollout checks

Before release, test in a staging environment: successful guest purchase without OTP; invalid/expired product; insufficient stock; invalid and expired access links; tampered order ID; Paystack callback in the same browser; opening the email link on another device; unpaid guest-order expiry and inventory restoration; rate-limit behavior; an email-provider outage; and a verified Paystack transaction with a mismatched amount or currency. Verify a guest cannot access another guest's order by changing only the order ID.
