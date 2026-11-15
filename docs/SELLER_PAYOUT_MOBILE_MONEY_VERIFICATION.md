# Seller Mobile Money wallet-ownership verification

## Security boundary

SMS verification confirms that the seller can receive a code at the saved phone number. It does not establish who is registered as the owner of the Mobile Money wallet. The destination stays in pending_verification until SMS control is checked, then in phone_control_verified_pending_ownership until ownership is independently reviewed. Neither state is eligible for payout.

## Authorized manual review

1. The seller must be an approved seller, and the OTP challenge must have succeeded for the unchanged saved destination.
2. A Super Admin must have recent MFA and use an authorized mobile-network or payment-provider channel to inspect the wallet's registered name.
3. The reviewer records the official provider reference or an internal support case reference and a meaningful reason.
4. The observed wallet-owner name must exactly match the saved account-holder name after conservative normalization and must match an approved seller identity name. For a company profile, either the approved company name or the approved legal representative name can match.
5. A mismatch must not be overridden. Reject the destination with a reason and evidence reference, then require the seller to update it before another review.

Every review decision and name-mismatch attempt is written transactionally to the payout-account event log and the Super Admin audit log. The account's encrypted details are rechecked inside the transaction so a destination changed during review cannot be approved accidentally.

## Scope

The endpoint changes verification status only. It does not create a transfer recipient, initiate a transfer, authorize a payout, or release seller funds. Settlement still requires the separate Super Admin settlement process. Do not treat a seller-provided name, SMS code, screenshot alone, or the successful creation of a transfer recipient as proof of wallet ownership.

Paystack's public documentation distinguishes bank-account resolution from Mobile Money transfer-recipient creation: the Mobile Money recipient example takes a name supplied in the request, phone number, and telco code. Kejetia therefore requires an independent provider-channel check rather than interpreting recipient creation as wallet-owner verification.

References:
- Paystack transfer-recipient documentation: https://paystack.com/docs/transfers/creating-transfer-recipients/
- Paystack account-number verification documentation: https://paystack.com/docs/identity-verification/verify-account-number/
