import { createHash } from "node:crypto";
import { NextResponse } from "next/server";
import { getDatabase } from "@/lib/mongodb";
import { hashPassword } from "@/lib/auth";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

export async function POST(request: Request) {
  if (!process.env.MONGODB_URI) return NextResponse.json({ error: "Account service is not configured." }, { status: 503, headers: { "Cache-Control": "no-store" } });
  const body = await request.json().catch(() => null);
  const token = typeof body?.token === "string" ? body.token : "";
  const password = typeof body?.password === "string" ? body.password : "";
  if (!token || token.length > 200) return NextResponse.json({ error: "This password-reset link is invalid or expired. Request a new one." }, { status: 400, headers: { "Cache-Control": "no-store" } });
  if (password.length < 8 || password.length > 128) return NextResponse.json({ error: "Password must be 8–128 characters." }, { status: 400, headers: { "Cache-Control": "no-store" } });

  const tokenHash = createHash("sha256").update(token).digest("hex");
  const db = await getDatabase();
  const now = new Date();
  const record = await db.collection("password_reset_tokens").findOne({ tokenHash, expiresAt: { $gt: now } });
  if (!record) return NextResponse.json({ error: "This password-reset link is invalid or expired. Request a new one." }, { status: 400, headers: { "Cache-Control": "no-store" } });

  const consumed = await db.collection("password_reset_tokens").deleteOne({ _id: record._id, tokenHash, expiresAt: { $gt: now } });
  if (!consumed.deletedCount) return NextResponse.json({ error: "This password-reset link has already been used. Request a new one." }, { status: 400, headers: { "Cache-Control": "no-store" } });

  const passwordHash = await hashPassword(password);
  const updated = await db.collection("users").updateOne({ _id: record.userId }, { $set: { passwordHash, updatedAt: now }, $unset: { passwordResetRequired: "" } });
  if (!updated.matchedCount) return NextResponse.json({ error: "The account could not be updated. Request a new reset link." }, { status: 400, headers: { "Cache-Control": "no-store" } });
  await db.collection("password_reset_tokens").deleteMany({ userId: record.userId });
  await db.collection("sessions").deleteMany({ userId: record.userId });
  return NextResponse.json({ ok: true, message: "Password reset successfully. You can now sign in with your new password." }, { headers: { "Cache-Control": "no-store" } });
}
