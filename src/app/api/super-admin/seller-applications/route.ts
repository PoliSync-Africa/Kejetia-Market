import { NextResponse } from "next/server";
import { VENDOR_SUBSCRIPTION_PRICING } from "@/lib/vendor-subscription-pricing.mjs";
import { readJsonObjectLimited } from "@/lib/limited-json";
import { ObjectId } from "mongodb";
import { getCurrentSuperAdmin } from "@/lib/super-admin-auth";
import { getDatabase, getMongoClient } from "@/lib/mongodb";
import { sendBrevoEmail } from "@/lib/brevo-email";
import { describeGhanaCardManualReview } from "@/lib/seller-identity-review.mjs";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

const NO_STORE = { "Cache-Control": "no-store" };

async function requireSuperAdmin(requireRecentMfa = false) {
  const user = await getCurrentSuperAdmin({ requireRecentMfa });
  return user;
}

function maskGhanaCardNumber(value: unknown) {
  if (typeof value !== "string") return null;
  const match = value.match(/^GHA-\d{9}-(\d)$/);
  return match ? `GHA-•••••••••-${match[1]}` : null;
}

function isEligibleSellerAge(value: unknown, now: Date) {
  if (typeof value !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const birthDate = new Date(value + "T00:00:00.000Z");
  if (Number.isNaN(birthDate.getTime()) || birthDate.toISOString().slice(0, 10) !== value) return false;
  const today = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()));
  if (birthDate >= today) return false;
  let age = today.getUTCFullYear() - birthDate.getUTCFullYear();
  if (today.getUTCMonth() < birthDate.getUTCMonth() || (today.getUTCMonth() === birthDate.getUTCMonth() && today.getUTCDate() < birthDate.getUTCDate())) age--;
  return age >= 21;
}

export async function GET() {
  // The application list includes personal identifiers and residential/business location data.
  const actor = await requireSuperAdmin(true);
  if (!actor) {
    return NextResponse.json({ error: "Super-admin access required." }, { status: 403, headers: NO_STORE });
  }

  const db = await getDatabase();
  const profiles = await db.collection("seller_profiles")
    .find({ status: "pending" }, {
      projection: {
        userId: 1,
        legalFirstName: 1,
        legalSurname: 1,
        dateOfBirth: 1,
        ghanaCardNumber: 1,
        phone: 1,
        phoneVerifiedAt: 1,
        ghanaPostGpsAddress: 1,
        shopLocation: 1,
        dispatchLocation: 1,
        townCity: 1,
        storeName: 1,
        description: 1,
        country: 1,
        region: 1,
        businessCertificateNumber: 1,
        ownershipType: 1,
        companyName: 1,
        referralSource: 1,
        businessDocumentKeys: 1,
        ghanaCardFrontKey: 1,
        ghanaCardManualReview: 1,
        identityVerificationStatus: 1,
        ghanaCardBackKey: 1,
        passportPhotoKey: 1,
        identityDocuments: 1,
        identityDocumentKeys: 1,
        businessType: 1,
        createdAt: 1,
        submittedAt: 1,
        updatedAt: 1
      }
    })
    .sort({ submittedAt: -1, createdAt: -1, updatedAt: -1 })
    .limit(200)
    .toArray();

  const userIds = profiles
    .map((profile) => profile.userId)
    .filter((id): id is ObjectId => id instanceof ObjectId);
  const users = userIds.length
    ? await db.collection("users").find({ _id: { $in: userIds } }, {
        projection: { firstName: 1, surname: 1, email: 1, phone: 1, role: 1, sellerStatus: 1, emailVerifiedAt: 1, verified: 1, emailVerificationRequired: 1 }
      }).toArray()
    : [];
  const usersById = new Map(users.map((user) => [user._id.toString(), user]));

  const applications = profiles.map((profile) => {
    const user = profile.userId instanceof ObjectId ? usersById.get(profile.userId.toString()) : null;
    const reviewable = Boolean(user && user.role === "seller" && user.sellerStatus === "pending");
    return {
      id: profile._id.toString(),
      reviewable,
      accountState: user ? { role: user.role, sellerStatus: user.sellerStatus || "not_seller" } : null,
      applicant: {
        firstName: typeof profile.legalFirstName === "string" ? profile.legalFirstName : (user?.firstName || ""),
        surname: typeof profile.legalSurname === "string" ? profile.legalSurname : (user?.surname || ""),
        email: typeof user?.email === "string" ? user.email : null,
        phone: typeof profile.phone === "string" ? profile.phone : (typeof user?.phone === "string" ? user.phone : null)
      },
      application: {
        dateOfBirth: typeof profile.dateOfBirth === "string" ? profile.dateOfBirth : null,
        ghanaCardNumberMasked: maskGhanaCardNumber(profile.ghanaCardNumber),
        ghanaCardReviewNote: describeGhanaCardManualReview(profile.ghanaCardManualReview?.reason),
        ghanaPostGpsAddress: typeof profile.ghanaPostGpsAddress === "string" ? profile.ghanaPostGpsAddress : "",
        shopLocation: typeof profile.shopLocation === "string" ? profile.shopLocation : "",
        townCity: typeof profile.townCity === "string" ? profile.townCity : "",
        storeName: typeof profile.storeName === "string" ? profile.storeName : "",
        description: typeof profile.description === "string" ? profile.description : "",
        country: typeof profile.country === "string" ? profile.country : "Ghana",
        region: typeof profile.region === "string" ? profile.region : "",
        businessCertificateNumber: typeof profile.businessCertificateNumber === "string" ? profile.businessCertificateNumber : "",
        businessDocumentCount: Array.isArray(profile.businessDocumentKeys) ? profile.businessDocumentKeys.length : 0,
        identityDocuments: {
          ghanaCardFront: typeof profile.ghanaCardFrontKey === "string" && Boolean(profile.ghanaCardFrontKey),
          ghanaCardBack: typeof profile.ghanaCardBackKey === "string" && Boolean(profile.ghanaCardBackKey),
          passportPhoto: typeof profile.passportPhotoKey === "string" && Boolean(profile.passportPhotoKey)
        },
        identityDocumentsAvailable: {
          cardFront: typeof profile.identityDocuments?.cardFront === "string",
          cardBack: typeof profile.identityDocuments?.cardBack === "string",
          passportPhoto: typeof profile.identityDocuments?.passportPhoto === "string"
        },
        businessType: typeof profile.businessType === "string" ? profile.businessType : "",
        ownershipType: typeof profile.ownershipType === "string" ? profile.ownershipType : "individual",
        companyName: typeof profile.companyName === "string" ? profile.companyName : "",
        dispatchLocation: typeof profile.dispatchLocation === "string" ? profile.dispatchLocation : "",
        referralSource: typeof profile.referralSource === "string" ? profile.referralSource : "",
        phoneVerified: Boolean(profile.phoneVerifiedAt),
        emailVerified: Boolean(user?.emailVerifiedAt || user?.verified === true),
        submittedAt: profile.submittedAt || profile.createdAt || profile.updatedAt || null
      }
    };
  });

  return NextResponse.json({ applications, count: applications.length, limit: 200 }, { headers: NO_STORE });
}

export async function POST(request: Request) {
  const actor = await requireSuperAdmin(true);
  if (!actor) {
    return NextResponse.json({ error: "Super-admin access required." }, { status: 403, headers: NO_STORE });
  }

  const parsedBody = await readJsonObjectLimited(request, 16 * 1024);
  if (parsedBody.kind === "too_large") {
    return NextResponse.json({ error: "Request body is too large." }, { status: 413, headers: { "Cache-Control": "no-store" } });
  }
  if (parsedBody.kind !== "ok") {
    return NextResponse.json({ error: "Invalid request body." }, { status: 400, headers: { "Cache-Control": "no-store" } });
  }
  const body = parsedBody.value;
  if (!body || typeof body !== "object" || Array.isArray(body)) {
    return NextResponse.json({ error: "Invalid request." }, { status: 400, headers: NO_STORE });
  }

  const applicationId = typeof body.applicationId === "string" ? body.applicationId.trim() : "";
  const decision = body.decision;
  const reason = typeof body.reason === "string" ? body.reason.trim() : "";
  if (!ObjectId.isValid(applicationId)) {
    return NextResponse.json({ error: "A valid vendor application ID is required." }, { status: 400, headers: NO_STORE });
  }
  if (decision !== "approve" && decision !== "reject") {
    return NextResponse.json({ error: "Decision must be approve or reject." }, { status: 400, headers: NO_STORE });
  }
  if (reason.length > 1000 || (decision === "reject" && reason.length < 10)) {
    return NextResponse.json({
      error: decision === "reject"
        ? "Provide a rejection reason between 10 and 1000 characters."
        : "The decision note must be 1000 characters or fewer."
    }, { status: 400, headers: NO_STORE });
  }

  const client = await getMongoClient();
  const db = await getDatabase();
  const profileId = new ObjectId(applicationId);
  const reviewedAt = new Date();
  const nextStatus = decision === "approve" ? "approved" : "rejected";
  const session = client.startSession();

  let outcome: "saved" | "not_found" | "conflict" | "phone_not_verified" | "email_not_verified" | "company_document_missing" | "age_not_eligible" = "conflict";
  let notificationEmail = "";
  let notificationName = "";
  const getOutcome = (): "saved" | "not_found" | "conflict" | "phone_not_verified" | "email_not_verified" | "company_document_missing" | "age_not_eligible" => outcome;
  try {
    await session.withTransaction(async () => {
      outcome = "conflict";
      const profile = await db.collection("seller_profiles").findOne(
        { _id: profileId, status: "pending" },
        { session, projection: { userId: 1, businessType: 1, businessDocumentKeys: 1, ownershipType: 1, phoneVerifiedAt: 1, storeName: 1, dateOfBirth: 1, vendorSubscription: 1 } }
      );
      if (!profile) {
        outcome = "not_found";
        return;
      }
      if (!(profile.userId instanceof ObjectId)) return;
      if (decision === "approve" && !isEligibleSellerAge(profile.dateOfBirth, reviewedAt)) {
        outcome = "age_not_eligible";
        return;
      }
      if (decision === "approve" && !profile.phoneVerifiedAt) {
        outcome = "phone_not_verified";
        return;
      }
      if (decision === "approve" && profile.ownershipType === "company" && (!Array.isArray(profile.businessDocumentKeys) || profile.businessDocumentKeys.length === 0)) {
        outcome = "company_document_missing";
        return;
      }

      const pendingSeller = await db.collection("users").findOne(
        { _id: profile.userId, role: "seller", sellerStatus: "pending" },
        { session, projection: { _id: 1, email: 1, firstName: 1, emailVerifiedAt: 1, verified: 1, emailVerificationRequired: 1 } }
      );
      if (!pendingSeller) return;
      if (decision === "approve" && !(pendingSeller.emailVerifiedAt || pendingSeller.verified === true)) {
        outcome = "email_not_verified";
        return;
      }
      notificationEmail = typeof pendingSeller.email === "string" ? pendingSeller.email : "";
      notificationName = typeof pendingSeller.firstName === "string" ? pendingSeller.firstName : "";

      const userUpdate = decision === "approve"
        ? await db.collection("users").updateOne(
            { _id: profile.userId, role: "seller", sellerStatus: "pending" },
            { $set: { role: "seller", sellerStatus: "approved", businessVerified: Array.isArray(profile.businessDocumentKeys) && profile.businessDocumentKeys.length > 0, updatedAt: reviewedAt } },
            { session }
          )
        : await db.collection("users").updateOne(
            { _id: profile.userId, role: "seller", sellerStatus: "pending" },
            {
              $set: {
                role: "buyer",
                sellerStatus: "not_seller",
                sellerApplicationRejectedAt: reviewedAt,
                updatedAt: reviewedAt
              }
            },
            { session }
          );
      if (userUpdate.modifiedCount !== 1) throw new Error("SELLER_REVIEW_CONFLICT");

      const existingPeriodEnd = profile.vendorSubscription?.currentPeriodEndAt
        ? new Date(profile.vendorSubscription.currentPeriodEndAt)
        : null;
      const hasCurrentPaidSubscription = ["active", "paid"].includes(String(profile.vendorSubscription?.status || "")) &&
        Boolean(existingPeriodEnd && Number.isFinite(existingPeriodEnd.getTime()) && existingPeriodEnd > reviewedAt);
      // A vendor who already had a trial or a paid period never gets a second trial.
      const awaitingFirstListing = !profile.vendorSubscription?.trialStartedAt && !existingPeriodEnd;
      const profileUpdate = await db.collection("seller_profiles").updateOne(
        { _id: profileId, status: "pending" },
        {
          $set: {
            ...(decision === "approve" && !hasCurrentPaidSubscription && awaitingFirstListing ? {
              // The 30-day trial starts later, when the first listing is approved.
              "vendorSubscription.status": "pending_first_listing",
              "vendorSubscription.currency": VENDOR_SUBSCRIPTION_PRICING.currency,
              "vendorSubscription.monthlyPriceGhs": VENDOR_SUBSCRIPTION_PRICING.standardMonthlyPriceGhs,
              "vendorSubscription.introductoryMonthlyPriceGhs": VENDOR_SUBSCRIPTION_PRICING.introductoryMonthlyPriceGhs,
              "vendorSubscription.yearlyPriceGhs": VENDOR_SUBSCRIPTION_PRICING.annualPriceGhs,
              "vendorSubscription.updatedAt": reviewedAt,
            } : {}),
            status: nextStatus,
            businessCertificateVerified: decision === "approve" && Array.isArray(profile.businessDocumentKeys) && profile.businessDocumentKeys.length > 0,
            reviewedAt,
            reviewedBy: actor._id,
            decisionReason: reason || null,
            updatedAt: reviewedAt
          }
        },
        { session }
      );
      if (profileUpdate.modifiedCount !== 1) throw new Error("SELLER_REVIEW_CONFLICT");

      await db.collection("admin_audit_log").insertOne({
        action: decision === "approve" ? "seller_application_approved" : "seller_application_rejected",
        actorId: actor._id,
        actorRole: "super_admin",
        targetType: "seller_application",
        targetId: profileId,
        userId: profile.userId,
        previousStatus: "pending",
        resultingStatus: nextStatus,
        reason: reason || null,
        createdAt: reviewedAt
      }, { session });

      outcome = "saved";
    });

    const committedOutcome = getOutcome();
    if (committedOutcome === "not_found") {
      return NextResponse.json({ error: "This vendor application is no longer pending or could not be found." }, { status: 404, headers: NO_STORE });
    }
    if (committedOutcome === "phone_not_verified") {
      return NextResponse.json({ error: "Mobile verification is required before approving this vendor. Ask the applicant to verify the application phone number, then refresh the review list." }, { status: 409, headers: NO_STORE });
    }
    if (committedOutcome === "email_not_verified") {
      return NextResponse.json({ error: "Email verification is required before approving this vendor. Ask the applicant to verify the application email, then refresh the review list." }, { status: 409, headers: NO_STORE });
    }
    if (committedOutcome === "age_not_eligible") {
      return NextResponse.json({ error: "Vendor approval is limited to applicants aged 21 or older. Verify the recorded date of birth or reject the application if the applicant is under 21." }, { status: 409, headers: NO_STORE });
    }
    if (committedOutcome === "company_document_missing") {
      return NextResponse.json({ error: "Company vendors must provide a business registration document before approval." }, { status: 409, headers: NO_STORE });
    }
    if (committedOutcome !== "saved") {
      return NextResponse.json({
        error: "The application could not be reviewed because the linked account is not in pending vendor status. Refresh the list and check the account state."
      }, { status: 409, headers: NO_STORE });
    }

    if (notificationEmail) {
      const safeName = notificationName.replace(/[&<>"]/g, "");
      const approved = decision === "approve";
      const messageText = approved
        ? "Your vendor account at Kejetia Online Mall has been approved. You can sign in and open Vendor Centre to prepare your product listings."
        : "Your vendor application at Kejetia Online Mall was not approved. Sign in to review the status and contact support if you need clarification.";
      try {
        await sendBrevoEmail({
          to: notificationEmail,
          subject: approved ? "Kejetia Online Mall vendor application approved" : "Kejetia Online Mall vendor application update",
          textContent: "Hello " + notificationName + ",\n\n" + messageText + "\n\nKejetia Online Mall",
          htmlContent: "<p>Hello " + safeName + ",</p><p>" + messageText + "</p><p>Kejetia Online Mall</p>"
        });
      } catch {
        // A notification delivery problem must not roll back a committed review decision.
        console.error("Seller application decision notification could not be sent.");
      }
    }

    return NextResponse.json({
      ok: true,
      applicationId,
      status: nextStatus,
      message: decision === "approve"
        ? "Vendor application approved. Vendor access is now enabled."
        : "Vendor application not approved. The account remains a customer and may submit a new application."
    }, { headers: NO_STORE });
  } catch (error) {
    if (error instanceof Error && error.message === "SELLER_REVIEW_CONFLICT") {
      return NextResponse.json({ error: "The application changed during review. Refresh the list and try again." }, { status: 409, headers: NO_STORE });
    }
    console.error("Seller application review failed:", error instanceof Error ? error.message : "unknown error");
    return NextResponse.json({ error: "Could not safely save the vendor decision and audit record." }, { status: 500, headers: NO_STORE });
  } finally {
    await session.endSession();
  }
}
