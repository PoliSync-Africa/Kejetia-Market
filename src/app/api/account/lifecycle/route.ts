import { NextResponse } from "next/server";
import { ObjectId } from "mongodb";
import { destroySession, getCurrentUser, verifyPassword } from "@/lib/auth";
import { getDatabase } from "@/lib/mongodb";
import { randomBytes } from "node:crypto";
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

  const now = new Date();
  if (action === "deactivate") {
    await db.collection("users").updateOne({ _id: user._id }, { $set: { deactivatedAt: now, updatedAt: now } });
    await db.collection("sessions").deleteMany({ userId: user._id });
    await destroySession();
    return NextResponse.json({ ok: true, message: "Your account is temporarily deactivated. Sign in again when you are ready to reactivate it." }, { headers: { "Cache-Control": "no-store" } });
  }

  const anonymizedEmail = `deleted+${user._id.toString()}@account.invalid`;
  await db.collection("users").updateOne({ _id: user._id }, { $set: {
    firstName: "Deleted", surname: "Account", email: anonymizedEmail,
    profilePhotoUrl: null, passwordHash: `deleted:${randomBytes(32).toString("hex")}`,
    disabledAt: now, deletedAt: now, updatedAt: now, role: "buyer", sellerStatus: "not_seller"
  }, $unset: { phone: "", dateOfBirth: "", ghanaCardNumber: "" } });
  await db.collection("sessions").deleteMany({ userId: user._id });
  await db.collection("seller_profiles").deleteMany({ userId: user._id });
  await db.collection("account_settings").deleteMany({ userId: user._id });
  await destroySession();
  return NextResponse.json({ ok: true, message: "Your account has been deleted and personal profile details have been anonymized. Some order and payment records may be retained where legally required." }, { headers: { "Cache-Control": "no-store" } });
}
