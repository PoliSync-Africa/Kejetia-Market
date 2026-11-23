import { createHash } from "node:crypto";
import { NextResponse } from "next/server";
import { getDatabase, getMongoClient } from "@/lib/mongodb";
import { cleanEmail, createSession, hashPassword } from "@/lib/auth";
import { destroySuperAdminSession } from "@/lib/super-admin-auth";
import { readJsonObjectLimited } from "@/lib/limited-json";

export const dynamic = "force-dynamic";

function fail(error: string, status = 400) {
  return NextResponse.json({ error }, { status, headers: { "Cache-Control": "no-store" } });
}

export async function GET(request: Request) {
  if (!process.env.MONGODB_URI) return fail("Account service is not configured.", 503);
  const token = new URL(request.url).searchParams.get("token") || "";
  if (!token || token.length > 200) return fail("Invitation token is missing or invalid.");
  const tokenHash = createHash("sha256").update(token).digest("hex");
  const db = await getDatabase();
  const invite = await db.collection("advertiser_invites").findOne({
    tokenHash, usedAt: { $exists: false }, revokedAt: { $exists: false }, expiresAt: { $gt: new Date() }
  });
  if (!invite) return fail("This invitation is invalid, expired or already used. Ask Kejetia Market for a new invitation.", 410);
  const application = await db.collection("advertiser_applications").findOne({ _id: invite.applicationId, status: "approved" });
  if (!application) return fail("The business application is not approved.", 403);
  if (application.userId != null || application.advertiserUserId != null) {
    return fail("This Business Account is already linked to an owner. Activation cannot replace account ownership.", 409);
  }
  return NextResponse.json({ email: cleanEmail(invite.email), expiresAt: invite.expiresAt }, { headers: { "Cache-Control": "no-store" } });
}

export async function POST(request: Request) {
  if (!process.env.MONGODB_URI) return fail("Account service is not configured.", 503);
  const parsedBody = await readJsonObjectLimited(request, 16 * 1024);
  if (parsedBody.kind === "too_large") return fail("Request body is too large.", 413);
  if (parsedBody.kind !== "ok") return fail("Invalid request body.");
  const body = parsedBody.value;
  const token = typeof body.token === "string" ? body.token : "";
  const firstName = typeof body.firstName === "string" ? body.firstName.trim().slice(0, 60) : "";
  const surname = typeof body.surname === "string" ? body.surname.trim().slice(0, 60) : "";
  const password = typeof body.password === "string" ? body.password : "";
  if (!token || token.length > 200 || !firstName || !surname) return fail("Invitation, first name and surname are required.");
  if (password.length < 8 || password.length > 128) return fail("Password must be 8–128 characters.");

  const tokenHash = createHash("sha256").update(token).digest("hex");
  const client = await getMongoClient();
  const db = await getDatabase();
  const invites = db.collection("advertiser_invites");
  const session = client.startSession();
  let outcome:
    | "created"
    | "invalid_invite"
    | "application_not_approved"
    | "application_already_owned"
    | "existing_user"
    | "invite_claim_failed"
    | "application_claim_failed" = "invalid_invite";
  let activatedUserId: unknown;

  try {
    await session.withTransaction(async () => {
      // MongoDB may retry a transaction callback; reset its result each time.
      outcome = "invalid_invite";
      activatedUserId = undefined;

      const invite = await invites.findOne({
        tokenHash, usedAt: { $exists: false }, revokedAt: { $exists: false }, expiresAt: { $gt: new Date() }
      }, { session });
      if (!invite) return;

      const applications = db.collection("advertiser_applications");
      const application = await applications.findOne(
        { _id: invite.applicationId, status: "approved" },
        { session }
      );
      if (!application) {
        outcome = "application_not_approved";
        return;
      }

      // Legacy applications can have userId without advertiserUserId. Either
      // field means ownership already exists and must never be overwritten.
      if (application.userId != null || application.advertiserUserId != null) {
        outcome = "application_already_owned";
        return;
      }

      const email = cleanEmail(invite.email);
      const existing = await db.collection("users").findOne({ email }, { session, projection: { _id: 1 } });
      if (existing) {
        outcome = "existing_user";
        return;
      }

      const now = new Date();
      const userResult = await db.collection("users").insertOne({
        firstName, surname, email, passwordHash: await hashPassword(password),
        role: "buyer", sellerStatus: "not_seller", verified: true,
        advertiserAccount: true, advertiserApplicationId: application._id,
        legalAcceptance: { accepted: true, policyVersion: "advertiser-invitation-v1", acceptedAt: now, accountType: "advertiser" },
        createdAt: now, updatedAt: now
      }, { session });
      activatedUserId = userResult.insertedId;

      const claim = await invites.updateOne(
        { _id: invite._id, usedAt: { $exists: false }, revokedAt: { $exists: false }, expiresAt: { $gt: new Date() } },
        { $set: { usedAt: now, userId: userResult.insertedId, updatedAt: now } },
        { session }
      );
      if (!claim.modifiedCount) {
        outcome = "invite_claim_failed";
        throw new Error("ADVERTISER_INVITE_CLAIM_FAILED");
      }

      // Compare-and-set ownership inside the same transaction. Even if another
      // workflow links the application concurrently, this cannot overwrite it.
      const applicationClaim = await applications.updateOne(
        { _id: application._id, status: "approved", userId: { $in: [null] }, advertiserUserId: { $in: [null] } },
        { $set: {
          userId: userResult.insertedId,
          advertiserUserId: userResult.insertedId,
          accountActivatedAt: now,
          updatedAt: now
        } },
        { session }
      );
      if (applicationClaim.matchedCount !== 1) {
        outcome = "application_claim_failed";
        throw new Error("ADVERTISER_APPLICATION_CLAIM_FAILED");
      }

      await db.collection("advertising_campaigns").updateMany(
        { advertiserApplicationId: application._id },
        { $set: { advertiserUserId: userResult.insertedId, updatedAt: now } },
        { session }
      );
      outcome = "created";
    });
  } catch (error) {
    const message = error instanceof Error ? error.message : "";
    if (message !== "ADVERTISER_INVITE_CLAIM_FAILED" && message !== "ADVERTISER_APPLICATION_CLAIM_FAILED") {
      if (typeof error === "object" && error !== null && "code" in error && error.code === 11000) {
        return fail("An account already uses this email. Sign in to that account and contact support to link advertiser access.", 409);
      }
      return fail("We could not activate this advertiser account. Please try again or request a new invitation.", 500);
    }
  } finally {
    await session.endSession();
  }

  if (outcome === "invalid_invite" || outcome === "invite_claim_failed") {
    return fail("This invitation is invalid, expired or already used. Ask Kejetia Market for a new invitation.", 410);
  }
  if (outcome === "application_not_approved") return fail("The business application is not approved.", 403);
  if (outcome === "application_already_owned" || outcome === "application_claim_failed") {
    return fail("This Business Account is already linked to an owner. Activation cannot replace account ownership.", 409);
  }
  if (outcome === "existing_user") {
    return fail("An account already uses this email. Sign in to that account and contact support to link advertiser access.", 409);
  }
  if (outcome !== "created" || !activatedUserId) return fail("Unable to activate this advertiser account.", 500);

  // Create a session only after the ownership transaction has committed.
  await destroySuperAdminSession();
  await createSession(activatedUserId as import("mongodb").ObjectId);
  return NextResponse.json({ ok: true, message: "Advertiser account activated.", redirectTo: "/advertise" }, { status: 201, headers: { "Cache-Control": "no-store" } });
}
