import { NextResponse } from "next/server";
import { ObjectId } from "mongodb";
import { destroySession, getCurrentUser, verifyPassword } from "@/lib/auth";
import { getDatabase } from "@/lib/mongodb";
import { readJsonObjectLimited } from "@/lib/limited-json";

export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  const current = await getCurrentUser();
  if (!current) return NextResponse.json({ error: "Sign in to manage your account." }, { status: 401, headers: { "Cache-Control": "no-store" } });

  const parsedBody = await readJsonObjectLimited(request, 16 * 1024);
  if (parsedBody.kind === "too_large") return NextResponse.json({ error: "Request body is too large." }, { status: 413, headers: { "Cache-Control": "no-store" } });
  if (parsedBody.kind !== "ok") return NextResponse.json({ error: "Invalid request body." }, { status: 400, headers: { "Cache-Control": "no-store" } });
  const body = parsedBody.value;
  const action = body.action;
  const password = typeof body.password === "string" ? body.password : "";
  if (typeof action !== "string" || !["deactivate", "delete"].includes(action)) return NextResponse.json({ error: "Choose a valid account action." }, { status: 400 });
  if (!password || password.length > 128) return NextResponse.json({ error: "Enter your current password to continue." }, { status: 400 });

  const db = await getDatabase();
  const user = await db.collection("users").findOne({ _id: new ObjectId(current._id.toString()) });
  if (!user || user.disabledAt || typeof user.passwordHash !== "string" || !(await verifyPassword(password, user.passwordHash))) {
    return NextResponse.json({ error: "Your password could not be verified." }, { status: 403 });
  }

  // Account lifecycle actions are for buyer/seller marketplace accounts only.
  // Staff, legacy admin roles, and unknown roles must use the privileged account
  // administration process; they must never enter the buyer/seller deletion flow.
  if (!["buyer", "seller"].includes(user.role)) {
    return NextResponse.json({ error: "This account type cannot be deactivated or deleted through marketplace account settings." }, { status: 403, headers: { "Cache-Control": "no-store" } });
  }

  const now = new Date();
  if (action === "deactivate") {
    await db.collection("users").updateOne({ _id: user._id }, { $set: { deactivatedAt: now, updatedAt: now } });
    await db.collection("sessions").deleteMany({ userId: user._id });
    await destroySession();
    return NextResponse.json({ ok: true, message: "Your account is temporarily deactivated. Sign in again when you are ready to reactivate it." }, { headers: { "Cache-Control": "no-store" } });
  }

  // Keep all deletion requests on the same 30-day grace period as account
  // settings. This prevents a legacy endpoint from bypassing the user's
  // cancellation window or immediately destroying data needed for open claims.
  const scheduledDeletionAt = new Date(now.getTime() + 30 * 24 * 60 * 60 * 1000);
  await db.collection("users").updateOne({ _id: user._id }, { $set: {
    deletionRequestedAt: now,
    scheduledDeletionAt,
    deactivatedAt: now,
    disabledAt: true,
    disabledByAccountDeletion: true,
    updatedAt: now
  } });
  await db.collection("account_lifecycle_events").insertOne({
    userId: user._id,
    action: "deletion_requested",
    createdAt: now,
    scheduledDeletionAt,
    source: "legacy_lifecycle_endpoint"
  });
  await db.collection("sessions").deleteMany({ userId: user._id });
  await destroySession();
  return NextResponse.json({
    ok: true,
    scheduledDeletionAt: scheduledDeletionAt.toISOString(),
    message: "Your account is deactivated and deletion is scheduled in 30 days. Signing in during this period cancels the request. Transaction records and unresolved claims may be retained where legally required."
  }, { headers: { "Cache-Control": "no-store" } });
}
