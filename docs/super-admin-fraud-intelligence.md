# Super Admin Fraud Detection Intelligence

## Access and controls

Open **Super Admin → Fraud Detection Intelligence** at `/super-admin/fraud-intelligence`. The page requires a valid Super Admin session; the data API requires recent MFA. Responses are not cached.

## Current rules-based signals

The API scans up to 1,500 orders created within the previous 90 days and returns up to 100 highest-scoring orders. It can flag:
- payment states recorded as failed, declined, error or cancelled, with extra weight for repeated failures;
- order totals of GHS 5,000 or more where the currency is GHS or not recorded;
- active order disputes;
- seller payout states that indicate a hold;
- five or more orders from the same buyer account within a 10-minute window;
- multiple refund records linked to an order;
- a delivered order whose recorded payment state is pending, failed, declined or unknown;
- a future-dated order timestamp.

Scores are heuristic triage values (0–100), not calibrated probabilities. Medium signals start at 25 and high signals at 60. Duplicate email/phone values are shown only as an aggregate indicator and do not automatically flag or sanction an account.

## Safety and known limits

This is a transparent rules engine, not a trained machine-learning model and not a fraud determination. It does not automatically block accounts, cancel orders, change order status, release funds or place payout holds. Review payment-provider evidence, dispute history and delivery records before acting. Shared family/business contact details, high-value purchases and payment failures may be legitimate.

The scan is bounded for response time. When the 1,500-order limit is reached, the response indicates that results may be incomplete. Current data coverage depends on the existing MongoDB order, dispute and refund records; the rules should be expanded only after payment and delivery schemas are verified.

## Next maturity steps

1. Add a persistent fraud-case lifecycle (open, assigned, reviewed, dismissed, escalated) with reasons and append-only audit history.
2. Integrate authoritative Paystack/Flutterwave verification and webhook outcomes rather than relying only on stored payment state.
3. Add velocity rules across account, IP/device signals only where collection is lawful and transparently disclosed.
4. Build labeled outcomes and monitor false positives before considering a trained model.
5. Add scheduled rescans and alert delivery after an operational owner and notification channel are agreed.
