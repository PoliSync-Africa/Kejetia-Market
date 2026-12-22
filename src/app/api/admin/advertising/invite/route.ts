import { createHash, randomBytes } from "node:crypto";
import { ObjectId } from "mongodb";
import { NextResponse } from "next/server";
import { getCurrentUser, hasPermission } from "@/lib/auth";
import { getCurrentSuperAdmin } from "@/lib/super-admin-auth";
import { getDatabase, getMongoClient } from "@/lib/mongodb";
import { readJsonObjectLimited } from "@/lib/limited-json";

export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  const [admin, superAdmin] = await Promise.all([
    getCurrentUser(),
    getCurrentSuperAdmin({ requireRecentMfa: true })
  ]);
  if (!superAdmin && (!admin || !hasPermission(admin, "advertising:review"))) {
    return NextResponse.json({ error: "Administrator access required." }, { status: 403, headers: { "Cache-Control": "no-store" } });
  }
  const actorId = superAdmin ? superAdmin._id : admin!._id;
  const parsedBody = await readJsonObjectLimited(request, 16 * 1024);
  if (parsedBody.kind === "too_large") {
    return NextResponse.json({ error: "Request body is too large." }, { status: 413, headers: { "Cache-Control": "no-store" } });
  }
  if (parsedBody.kind !== "ok") {
    return NextResponse.json({ error: "Invalid request body." }, { status: 400, headers: { "Cache-Control": "no-store" } });
  }
  const body = parsedBody.value;
  const applicationId = typeof body?.applicationId === "string" ? body.applicationId : "";
  if (!ObjectId.isValid(applicationId)) {
    return NextResponse.json({ error: "A valid application ID is required." }, { status: 400, headers: { "Cache-Control": "no-store" } });
  }

  const client = await getMongoClient();
  const db = await getDatabase();
  const applicationObjectId = new ObjectId(applicationId);
  const now = new Date();
  const token = randomBytes(32).toString("base64url");
  const tokenHash = createHash("sha256").update(token).digest("hex");
  const expiresAt = new Date(now.getTime() + 72 * 60 * 60 * 1000);
  const session = client.startSession();
  let outcome: "created" | "application_not_approved" | "application_already_owned" | "missing_email" | "existing_user" = "application_not_approved";
  let email = "";
  const getOutcome = (): typeof outcome => outcome;

  try {
    await session.withTransaction(async () => {
      outcome = "application_not_approved";
      email = "";
      const application = await db.collection("advertiser_applications").findOne(
        { _id: applicationObjectId, status: "approved" },
        { session, projection: { email: 1, userId: 1, advertiserUserId: 1 } }
      );
      if (!application) return;

      // Invitations are only for applications that have no linked account. Never
      // create an activation path that could replace an existing owner.
      if (application.userId != null || application.advertiserUserId != null) {
        outcome = "application_already_owned";
        return;
      }

      email = typeof application.email === "string" ? application.email.trim().toLowerCase() : "";
      if (!email) {
        outcome = "missing_email";
        return;
      }

      const existingUser = await db.collection("users").findOne({ email }, { session, projection: { _id: 1 } });
      if (existingUser) {
        outcome = "existing_user";
        return;
      }

      await db.collection("advertiser_invites").updateMany(
        { applicationId: applicationObjectId, usedAt: { $exists: false } },
        { $set: { revokedAt: now, updatedAt: now } },
        { session }
      );
      await db.collection("advertiser_invites").insertOne({
        applicationId: applicationObjectId,
        email,
        tokenHash,
        createdBy: actorId,
        createdAt: now,
        expiresAt
      }, { session });
      await db.collection("admin_audit_log").insertOne({
        actorId,
        action: "advertiser_invitation_created",
        targetId: applicationObjectId,
        createdAt: now
      }, { session });
      outcome = "created";
    });
  } finally {
    await session.endSession();
  }

  const finalOutcome = getOutcome();
  if (finalOutcome === "application_not_approved") {
    return NextResponse.json({ error: "Approve the business application before issuing an invitation." }, { status: 409 });
  }
  if (finalOutcome === "application_already_owned") {
    return NextResponse.json({ error: "This Business Account is already linked to an owner. Activation invitations cannot be used to replace account ownership." }, { status: 409, headers: { "Cache-Control": "no-store" } });
  }
  if (finalOutcome === "missing_email") {
    return NextResponse.json({ error: "This application has no email address. Add an email and have the business re-submit, or use the existing account sign-in path." }, { status: 400 });
  }
  if (finalOutcome === "existing_user") {
    return NextResponse.json({ error: "An account already uses this email. Ask the company to sign in with that account; do not create a duplicate account." }, { status: 409 });
  }

  const baseUrl = process.env.NEXT_PUBLIC_SITE_URL || new URL(request.url).origin;
  const activationUrl = new URL("/advertiser/activate", baseUrl);
  activationUrl.searchParams.set("token", token);
  return NextResponse.json({
    ok: true,
    email,
    expiresAt,
    activationUrl: activationUrl.toString(),
    message: "Invitation created. Copy the link and send it to the verified business contact. The link expires in 72 hours."
  }, { headers: { "Cache-Control": "no-store" } });
}
