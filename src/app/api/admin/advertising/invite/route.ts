import { createHash, randomBytes } from "node:crypto";
import { ObjectId } from "mongodb";
import { NextResponse } from "next/server";
import { getCurrentUser, hasPermission } from "@/lib/auth";
import { getDatabase } from "@/lib/mongodb";

export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  const admin = await getCurrentUser();
  if (!hasPermission(admin, "advertising:review")) {
    return NextResponse.json({ error: "Administrator access required." }, { status: 403 });
  }
  const configuredSiteUrl = process.env.NEXT_PUBLIC_SITE_URL || process.env.NEXT_PUBLIC_APP_URL;
  let siteUrl: URL;
  try {
    if (!configuredSiteUrl) throw new Error("SITE_URL_NOT_CONFIGURED");
    siteUrl = new URL(configuredSiteUrl);
    if (!["https:", "http:"].includes(siteUrl.protocol) || siteUrl.username || siteUrl.password) throw new Error("INVALID_SITE_URL");
    if (process.env.NODE_ENV === "production" && siteUrl.protocol !== "https:") throw new Error("HTTPS_REQUIRED");
  } catch {
    return NextResponse.json({ error: "A valid canonical site URL must be configured before issuing advertiser invitations." }, { status: 503 });
  }

  const body = await request.json().catch(() => null);
  const applicationId = typeof body?.applicationId === "string" ? body.applicationId : "";
  if (!ObjectId.isValid(applicationId)) {
    return NextResponse.json({ error: "A valid application ID is required." }, { status: 400 });
  }

  const db = await getDatabase();
  const applications = db.collection("advertiser_applications");
  const application = await applications.findOne({ _id: new ObjectId(applicationId), status: "approved" });
  if (!application) {
    return NextResponse.json({ error: "Approve the business application before issuing an invitation." }, { status: 409 });
  }
  const email = typeof application.email === "string" ? application.email.trim().toLowerCase() : "";
  if (!email) return NextResponse.json({ error: "This application has no email address. Add an email and have the business re-submit, or use the existing account sign-in path." }, { status: 400 });

  const existingUser = await db.collection("users").findOne({ email });
  if (existingUser) {
    return NextResponse.json({ error: "An account already uses this email. Ask the company to sign in with that account; do not create a duplicate account." }, { status: 409 });
  }

  const now = new Date();
  const token = randomBytes(32).toString("base64url");
  const tokenHash = createHash("sha256").update(token).digest("hex");
  await db.collection("advertiser_invites").updateMany(
    { applicationId: application._id, usedAt: { $exists: false } },
    { $set: { revokedAt: now, updatedAt: now } }
  );
  await db.collection("advertiser_invites").insertOne({
    applicationId: application._id,
    email,
    tokenHash,
    createdBy: admin?._id,
    createdAt: now,
    expiresAt: new Date(now.getTime() + 72 * 60 * 60 * 1000)
  });
  const activationUrl = new URL("/advertiser/activate", siteUrl.origin);
  activationUrl.searchParams.set("token", token);
  await db.collection("admin_audit_log").insertOne({
    actorId: admin?._id,
    action: "advertiser_invitation_created",
    targetId: application._id,
    createdAt: now
  });
  return NextResponse.json({
    ok: true,
    email,
    expiresAt: new Date(now.getTime() + 72 * 60 * 60 * 1000),
    activationUrl: activationUrl.toString(),
    message: "Invitation created. Copy the link and send it to the verified business contact. The link expires in 72 hours."
  }, { headers: { "Cache-Control": "no-store" } });
}
