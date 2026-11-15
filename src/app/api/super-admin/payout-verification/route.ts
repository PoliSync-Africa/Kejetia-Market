import { createDecipheriv } from "node:crypto";
import { NextResponse } from "next/server";
import { ObjectId } from "mongodb";
import { getCurrentSuperAdmin } from "@/lib/super-admin-auth";
import { getDatabase, getMongoClient } from "@/lib/mongodb";
import { readJsonObjectLimited } from "@/lib/limited-json";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

const NO_STORE = { "Cache-Control": "no-store" };
const REVIEWABLE_STATUS = "phone_control_verified_pending_ownership";

type EncryptedPayoutDetails = { iv: string; tag: string; ciphertext: string };
type PayoutDetails = { accountHolderName?: unknown; accountNumber?: unknown };
type SellerProfile = {
  userId?: ObjectId;
  ownershipType?: unknown;
  legalFirstName?: unknown;
  legalSurname?: unknown;
  companyName?: unknown;
  status?: unknown;
};

function getEncryptionKey() {
  const encoded = process.env.SELLER_PAYOUT_ENCRYPTION_KEY;
  if (!encoded) return null;
  const key = Buffer.from(encoded, "base64");
  return key.length === 32 && key.toString("base64") === encoded ? key : null;
}

function decryptPayoutDetails(encrypted: EncryptedPayoutDetails, key: Buffer, userId: string): PayoutDetails {
  const decipher = createDecipheriv("aes-256-gcm", key, Buffer.from(encrypted.iv, "base64"));
  decipher.setAAD(Buffer.from(userId, "utf8"));
  decipher.setAuthTag(Buffer.from(encrypted.tag, "base64"));
  const plaintext = Buffer.concat([
    decipher.update(Buffer.from(encrypted.ciphertext, "base64")),
    decipher.final()
  ]).toString("utf8");
  const value = JSON.parse(plaintext) as PayoutDetails;
  return value && typeof value === "object" && !Array.isArray(value) ? value : {};
}

function text(value: unknown) {
  return typeof value === "string" ? value.trim().replace(/\s+/g, " ").slice(0, 160) : "";
}

function normalizeAccountName(value: string) {
  return value.normalize("NFKD").replace(/\p{Diacritic}/gu, "").toLowerCase().replace(/[^a-z0-9]/g, "");
}

function registeredIdentityNames(profile: SellerProfile | null) {
  if (!profile || profile.status !== "approved") return [];
  const personName = [profile.legalFirstName, profile.legalSurname]
    .filter((part): part is string => typeof part === "string" && Boolean(part.trim()))
    .join(" ")
    .trim();
  const names = profile.ownershipType === "company"
    ? [text(profile.companyName), personName]
    : [personName];
  return Array.from(new Set(names.filter((name) => normalizeAccountName(name).length >= 2)));
}

function safeProfileName(profile: SellerProfile | null) {
  if (!profile) return "";
  if (profile.ownershipType === "company" && typeof profile.companyName === "string" && profile.companyName.trim()) {
    return profile.companyName.trim();
  }
  return [profile.legalFirstName, profile.legalSurname]
    .filter((part): part is string => typeof part === "string" && Boolean(part.trim()))
    .join(" ")
    .trim();
}

function responseError(error: string, status: number) {
  return NextResponse.json({ error }, { status, headers: NO_STORE });
}

export async function GET() {
  const actor = await getCurrentSuperAdmin({ requireRecentMfa: true });
  if (!actor) {
    return responseError("Super Admin access with recent MFA is required to view full payout numbers.", 403);
  }

  const db = await getDatabase();
  const key = getEncryptionKey();
  const accounts = await db.collection("seller_payout_accounts")
    .find({
      method: "mobile_money",
      status: REVIEWABLE_STATUS,
      phoneControlVerifiedAt: { $type: "date" }
    }, {
      projection: {
        userId: 1,
        provider: 1,
        accountNumberLast4: 1,
        encryptedDetails: 1,
        status: 1,
        phoneControlVerifiedAt: 1,
        updatedAt: 1
      }
    })
    .sort({ phoneControlVerifiedAt: 1, updatedAt: 1 })
    .limit(100)
    .toArray();

  const sellerIds = accounts
    .map((account) => account.userId)
    .filter((id): id is ObjectId => id instanceof ObjectId);
  const [users, profiles] = sellerIds.length
    ? await Promise.all([
        db.collection("users").find({ _id: { $in: sellerIds } }, {
          projection: { firstName: 1, surname: 1, email: 1, role: 1, sellerStatus: 1, disabledAt: 1 }
        }).toArray(),
        db.collection("seller_profiles").find({ userId: { $in: sellerIds } }, {
          projection: { userId: 1, ownershipType: 1, legalFirstName: 1, legalSurname: 1, companyName: 1, status: 1 }
        }).toArray()
      ])
    : [[], []];

  const usersById = new Map(users.map((user) => [user._id.toString(), user]));
  const profilesByUserId = new Map(profiles.map((profile) => [
    profile.userId instanceof ObjectId ? profile.userId.toString() : "",
    profile as SellerProfile
  ]));

  const items = accounts.filter((account) => {
    const sellerId = account.userId instanceof ObjectId ? account.userId.toString() : "";
    const user = usersById.get(sellerId);
    return user?.role === "seller" && user.sellerStatus === "approved" && !user.disabledAt;
  }).map((account) => {
    const sellerId = account.userId instanceof ObjectId ? account.userId.toString() : "";
    const user = usersById.get(sellerId);
    const profile = profilesByUserId.get(sellerId) || null;
    let details: PayoutDetails | null = null;
    if (key && account.encryptedDetails && sellerId) {
      try {
        details = decryptPayoutDetails(account.encryptedDetails as EncryptedPayoutDetails, key, sellerId);
      } catch {
        details = null;
      }
    }
    const phoneNumber = typeof details?.accountNumber === "string" ? details.accountNumber : null;
    const holderName = typeof details?.accountHolderName === "string" ? details.accountHolderName : null;
    return {
      userId: sellerId,
      sellerName: safeProfileName(profile) || [user?.firstName, user?.surname].filter(Boolean).join(" ") || "Seller",
      sellerEmail: typeof user?.email === "string" ? user.email : null,
      provider: typeof account.provider === "string" ? account.provider : "Mobile Money",
      accountNumber: phoneNumber,
      accountNumberMasked: "•••• " + String(account.accountNumberLast4 || "••••"),
      accountHolderName: holderName,
      registeredIdentityNames: registeredIdentityNames(profile),
      status: REVIEWABLE_STATUS,
      phoneControlVerifiedAt: account.phoneControlVerifiedAt || null,
      updatedAt: account.updatedAt || null,
      detailsAvailable: Boolean(phoneNumber && holderName)
    };
  });

  return NextResponse.json({
    items,
    count: items.length,
    limit: 100,
    note: "SMS verifies phone control only. Confirm the wallet owner in an authorized provider channel and record its evidence reference before approving."
  }, { headers: NO_STORE });
}

export async function POST(request: Request) {
  const actor = await getCurrentSuperAdmin({ requireRecentMfa: true });
  if (!actor) {
    return responseError("Super Admin access with recent MFA is required to change payout verification.", 403);
  }

  const parsed = await readJsonObjectLimited(request, 8 * 1024);
  if (parsed.kind === "too_large") return responseError("Request body is too large.", 413);
  if (parsed.kind !== "ok" || !parsed.value || typeof parsed.value !== "object" || Array.isArray(parsed.value)) {
    return responseError("Invalid review request.", 400);
  }

  const body = parsed.value;
  const userIdValue = typeof body.userId === "string" ? body.userId.trim() : "";
  const decision = body.decision;
  const reason = typeof body.reason === "string" ? body.reason.trim() : "";
  const evidenceReference = typeof body.evidenceReference === "string" ? body.evidenceReference.trim() : "";
  const observedWalletName = typeof body.verifiedWalletName === "string" ? body.verifiedWalletName.trim().replace(/\s+/g, " ") : "";

  if (!ObjectId.isValid(userIdValue)) return responseError("A valid seller account is required.", 400);
  if (decision !== "approve" && decision !== "reject") return responseError("Decision must be approve or reject.", 400);
  if (reason.length < 10 || reason.length > 1000 || /[\u0000-\u001f<>]/.test(reason)) {
    return responseError("Provide a review reason between 10 and 1000 characters without control characters.", 400);
  }
  if (evidenceReference.length < 5 || evidenceReference.length > 160 || /[\u0000-\u001f<>]/.test(evidenceReference)) {
    return responseError("Provide a valid provider or support evidence reference between 5 and 160 characters.", 400);
  }
  if (decision === "approve" && (observedWalletName.length < 2 || observedWalletName.length > 160 || /[\u0000-\u001f<>]/.test(observedWalletName))) {
    return responseError("Enter the wallet owner name exactly as shown by the authorized provider verification channel.", 400);
  }

  const userId = new ObjectId(userIdValue);
  const client = await getMongoClient();
  const db = await getDatabase();
  const session = client.startSession();
  const now = new Date();
  const outcomeState: { value: "approved" | "rejected" | "not_reviewable" | "seller_not_approved" | "identity_missing" | "details_unavailable" | "name_mismatch" | "conflict" } = { value: "conflict" };

  try {
    await session.withTransaction(async () => {
      outcomeState.value = "conflict";
      const accounts = db.collection("seller_payout_accounts");
      const account = await accounts.findOne({
        userId,
        method: "mobile_money",
        status: REVIEWABLE_STATUS,
        phoneControlVerifiedAt: { $type: "date" }
      }, { session });

      if (!account) {
        outcomeState.value = "not_reviewable";
        return;
      }

      if (decision === "approve") {
        const seller = await db.collection("users").findOne(
          { _id: userId },
          { session, projection: { role: 1, sellerStatus: 1, disabledAt: 1 } }
        );
        if (!seller || seller.role !== "seller" || seller.sellerStatus !== "approved" || seller.disabledAt) {
          outcomeState.value = "seller_not_approved";
          await db.collection("admin_audit_log").insertOne({
            actorId: actor._id,
            actorType: "super_admin",
            action: "seller_payout_mobile_money_review_seller_not_approved",
            targetType: "seller_payout_account",
            targetId: userId.toString(),
            reason,
            evidenceReference,
            previousStatus: account.status,
            nextStatus: account.status,
            createdAt: now
          }, { session });
          return;
        }
      }

      const key = getEncryptionKey();
      let details: PayoutDetails;
      try {
        if (!key || !account.encryptedDetails || typeof account.encryptedDetails.ciphertext !== "string") {
          throw new Error("SAVED_PAYOUT_DETAILS_UNAVAILABLE");
        }
        details = decryptPayoutDetails(account.encryptedDetails as EncryptedPayoutDetails, key, userId.toString());
        if (typeof details.accountHolderName !== "string" || typeof details.accountNumber !== "string") {
          throw new Error("SAVED_PAYOUT_DETAILS_INCOMPLETE");
        }
      } catch {
        outcomeState.value = "details_unavailable";
        return;
      }

      const profile = decision === "approve"
        ? await db.collection("seller_profiles").findOne(
            { userId, status: "approved" },
            { session, projection: { userId: 1, ownershipType: 1, legalFirstName: 1, legalSurname: 1, companyName: 1, status: 1 } }
          ) as SellerProfile | null
        : null;

      if (decision === "approve") {
        const identityNames = registeredIdentityNames(profile);
        if (identityNames.length === 0) {
          outcomeState.value = "identity_missing";
          await db.collection("admin_audit_log").insertOne({
            actorId: actor._id,
            actorType: "super_admin",
            action: "seller_payout_mobile_money_review_identity_missing",
            targetType: "seller_payout_account",
            targetId: userId.toString(),
            reason,
            evidenceReference,
            previousStatus: account.status,
            nextStatus: account.status,
            createdAt: now
          }, { session });
          return;
        }

        const normalizedObservedName = normalizeAccountName(observedWalletName);
        const normalizedSavedName = normalizeAccountName(details.accountHolderName);
        const observedMatchesProfile = identityNames.some((name) => normalizeAccountName(name) === normalizedObservedName);
        if (normalizedObservedName.length < 2 || normalizedObservedName !== normalizedSavedName || !observedMatchesProfile) {
          outcomeState.value = "name_mismatch";
          await db.collection("admin_audit_log").insertOne({
            actorId: actor._id,
            actorType: "super_admin",
            action: "seller_payout_mobile_money_review_name_mismatch",
            targetType: "seller_payout_account",
            targetId: userId.toString(),
            reason,
            evidenceReference,
            previousStatus: account.status,
            nextStatus: account.status,
            createdAt: now
          }, { session });
          await db.collection("seller_payout_account_events").insertOne({
            action: "seller_payout_mobile_money_review_name_mismatch",
            userId,
            actorId: actor._id,
            method: "mobile_money",
            provider: account.provider,
            accountNumberLast4: account.accountNumberLast4,
            status: account.status,
            reason,
            evidenceReference,
            verificationProvider: "manual_provider_review",
            createdAt: now
          }, { session });
          return;
        }
      }

      const nextStatus = decision === "approve" ? "verified" : "verification_rejected";
      const nextResult = decision === "approve" ? "manual_wallet_ownership_confirmed" : "manual_wallet_ownership_rejected";
      const setFields: Record<string, unknown> = {
        status: nextStatus,
        verificationProvider: "manual_provider_review",
        lastVerificationResult: nextResult,
        ownershipReview: {
          decision,
          evidenceReference,
          reason,
          reviewedBy: actor._id,
          reviewedAt: now,
          ...(decision === "approve" ? { verifiedWalletNameNormalized: normalizeAccountName(observedWalletName) } : {})
        },
        updatedAt: now
      };
      if (decision === "approve") setFields.verifiedAt = now;

      const update = await accounts.updateOne({
        userId,
        method: "mobile_money",
        status: REVIEWABLE_STATUS,
        phoneControlVerifiedAt: { $type: "date" },
        "encryptedDetails.ciphertext": account.encryptedDetails.ciphertext
      }, {
        $set: setFields,
        ...(decision === "reject" ? { $unset: { verifiedAt: "" } } : {})
      }, { session });

      if (update.modifiedCount !== 1) {
        outcomeState.value = "conflict";
        return;
      }

      const action = decision === "approve"
        ? "seller_payout_mobile_money_ownership_manually_verified"
        : "seller_payout_mobile_money_ownership_review_rejected";

      await db.collection("seller_payout_account_events").insertOne({
        action,
        userId,
        actorId: actor._id,
        method: "mobile_money",
        provider: account.provider,
        accountNumberLast4: account.accountNumberLast4,
        status: nextStatus,
        verificationProvider: "manual_provider_review",
        evidenceReference,
        reason,
        createdAt: now
      }, { session });

      await db.collection("admin_audit_log").insertOne({
        actorId: actor._id,
        actorType: "super_admin",
        action,
        targetType: "seller_payout_account",
        targetId: userId.toString(),
        reason,
        evidenceReference,
        previousStatus: account.status,
        nextStatus,
        verificationProvider: "manual_provider_review",
        createdAt: now
      }, { session });

      outcomeState.value = decision === "approve" ? "approved" : "rejected";
    });
  } catch (error) {
    console.error("Unable to record Mobile Money ownership review:", error instanceof Error ? error.message : "unknown error");
    return responseError("The review could not be recorded safely. No payout was initiated; refresh the queue and try again.", 503);
  } finally {
    await session.endSession();
  }

  if (outcomeState.value === "approved") {
    return NextResponse.json({ ok: true, status: "verified", message: "Mobile Money wallet ownership was confirmed and the decision was audited. No transfer was initiated." }, { headers: NO_STORE });
  }
  if (outcomeState.value === "rejected") {
    return NextResponse.json({ ok: true, status: "verification_rejected", message: "The Mobile Money destination was rejected and remains ineligible for payout. The seller must update the destination before another review." }, { headers: NO_STORE });
  }
  if (outcomeState.value === "name_mismatch") {
    return responseError("The provider's wallet-owner name must exactly match the saved account-holder name and an approved seller identity name. No approval was recorded; the attempted review was audited.", 409);
  }
  if (outcomeState.value === "seller_not_approved") {
    return responseError("Only an active, approved seller can have a Mobile Money destination verified.", 409);
  }
  if (outcomeState.value === "identity_missing") {
    return responseError("The approved seller identity record is missing or incomplete. No approval was recorded; correct the seller profile before retrying.", 409);
  }
  if (outcomeState.value === "details_unavailable") {
    return responseError("Saved payout details could not be verified safely. No status change was made; contact support.", 503);
  }
  if (outcomeState.value === "not_reviewable") {
    return responseError("This destination is no longer awaiting Mobile Money ownership review. Refresh the queue.", 409);
  }
  return responseError("The destination changed during review. Refresh the queue before trying again.", 409);
}
