import { createHash } from "node:crypto";
import { NextResponse } from "next/server";
import { getDatabase } from "@/lib/mongodb";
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
  const db = await getDatabase();
  const invites = db.collection("advertiser_invites");
  const invite = await invites.findOne({
    tokenHash, usedAt: { $exists: false }, revokedAt: { $exists: false }, expiresAt: { $gt: new Date() }
  });
  if (!invite) return fail("This invitation is invalid, expired or already used. Ask Kejetia Market for a new invitation.", 410);

  const application = await db.collection("advertiser_applications").findOne({ _id: invite.applicationId, status: "approved" });
  if (!application) return fail("The business application is not approved.", 403);
  const email = cleanEmail(invite.email);
  const existing = await db.collection("users").findOne({ email });
  if (existing) return fail("An account already uses this email. Sign in to that account and contact support to link advertiser access.", 409);

  const now = new Date();
  let userResult;
  try {
    userResult = await db.collection("users").insertOne({
      firstName, surname, email, passwordHash: await hashPassword(password),
      role: "buyer", sellerStatus: "not_seller", verified: true,
      advertiserAccount: true, advertiserApplicationId: application._id,
      legalAcceptance: { accepted: true, policyVersion: "advertiser-invitation-v1", acceptedAt: now, accountType: "advertiser" },
      createdAt: now, updatedAt: now
    });
  } catch (error) {
    // A competing request may claim the email after the pre-check. Return a safe
    // conflict instead of leaking a duplicate-key exception as an unhandled 500.
    if (typeof error === "object" && error !== null && "code" in error && error.code === 11000) {
      return fail("An account already uses this email. Sign in to that account and contact support to link advertiser access.", 409);
    }
    return fail("We could not activate this advertiser account. Please try again or request a new invitation.", 500);
  }
  const claim = await invites.updateOne(
    { _id: invite._id, usedAt: { $exists: false }, revokedAt: { $exists: false }, expiresAt: { $gt: new Date() } },
    { $set: { usedAt: now, userId: userResult.insertedId, updatedAt: now } }
  );
  if (!claim.modifiedCount) {
    await db.collection("users").deleteOne({ _id: userResult.insertedId });
    return fail("This invitation has already been used. Ask for a new invitation.", 409);
  }
  await db.collection("advertiser_applications").updateOne(
    { _id: application._id, status: "approved" },
    { $set: { userId: userResult.insertedId, advertiserUserId: userResult.insertedId, accountActivatedAt: now, updatedAt: now } }
  );
  await db.collection("advertising_campaigns").updateMany(
    { advertiserApplicationId: application._id },
    { $set: { advertiserUserId: userResult.insertedId, updatedAt: now } }
  );
  // Advertiser activation authenticates a standard marketplace identity.
  await destroySuperAdminSession();
  await createSession(userResult.insertedId);
  return NextResponse.json({ ok: true, message: "Advertiser account activated.", redirectTo: "/advertise" }, { status: 201, headers: { "Cache-Control": "no-store" } });
}
