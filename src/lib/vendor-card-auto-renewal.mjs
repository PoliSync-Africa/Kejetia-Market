import { encryptVendorCardAuthorization } from "./vendor-card-authorization.mjs";

/**
 * Store a verified, reusable card authorization as pending enrollment only.
 * This deliberately does not enable charging: a renewal worker and cancellation
 * lifecycle must be deployed before any authorization can become chargeable.
 */
export async function storePendingVendorCardAuthorization({ db, userId, payment, authorization, now = new Date() }) {
  if (!payment || payment.autoRenewConsent !== true || !payment.autoRenewConsentAt ||
      payment.autoRenewConsentVersion !== "vendor-card-auto-renewal-v1") {
    return { stored: false, reason: "consent_not_recorded" };
  }
  if (!authorization || authorization.reusable !== true ||
      String(authorization.channel || "").toLowerCase() !== "card" ||
      typeof authorization.authorization_code !== "string") {
    return { stored: false, reason: "reusable_card_authorization_unavailable" };
  }
  const encryptedAuthorization = encryptVendorCardAuthorization(authorization.authorization_code, String(userId));
  await db.collection("vendor_card_authorizations").updateOne(
    { _id: userId },
    {
      $set: {
        encryptedAuthorization,
        status: "pending_activation",
        consentAt: payment.autoRenewConsentAt,
        consentVersion: payment.autoRenewConsentVersion,
        consentPaymentReference: payment.reference,
        authorizationChannel: "card",
        reusable: true,
        lastFour: typeof authorization.last4 === "string" && /^\\d{4}$/.test(authorization.last4) ? authorization.last4 : null,
        expiryMonth: /^\\d{1,2}$/.test(String(authorization.exp_month || "")) ? Number(authorization.exp_month) : null,
        expiryYear: /^\\d{4}$/.test(String(authorization.exp_year || "")) ? Number(authorization.exp_year) : null,
        updatedAt: now
      },
      $setOnInsert: { createdAt: now }
    },
    { upsert: true }
  );
  return { stored: true, status: "pending_activation" };
}
