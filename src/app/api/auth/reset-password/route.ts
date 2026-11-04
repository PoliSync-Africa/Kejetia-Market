import { createHash } from "node:crypto";
import { NextResponse } from "next/server";
import { getDatabase } from "@/lib/mongodb";
import { hashPassword } from "@/lib/auth";
import { hashEmailVerificationCode } from "@/lib/brevo-email";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

export async function POST(request: Request) {
  if (!process.env.MONGODB_URI) return NextResponse.json({ error: "Account service is not configured." }, { status: 503, headers: { "Cache-Control": "no-store" } });
  const body = await request.json().catch(() => null);
  const email = typeof body?.email === "string" ? body.email.trim().toLowerCase() : "";
  const code = typeof body?.code === "string" ? body.code.trim() : "";
  const password = typeof body?.password === "string" ? body.password : "";
  if (!/^[^\\s@]+@[^\\s@]+\\.[^\\s@]+$/.test(email) || !/^\\d{6}$/.test(code)) return NextResponse.json({ error: "Enter the email address and six-digit recovery code." }, { status: 400, headers: { "Cache-Control": "no-store" } });
  if (password.length < 8 || password.length > 128) return NextResponse.json({ error: "Password must be 8–128 characters." }, { status: 400, headers: { "Cache-Control": "no-store" } });

  const db = await getDatabase();
  const now = new Date();
  const codeHash = hashEmailVerificationCode(code);
  const record = await db.collection("password_reset_codes").findOne({ email, codeHash, expiresAt: { $gt: now } });
  if (!record) {
    const candidate = await db.collection("password_reset_codes").findOne({ email, expiresAt: { $gt: now } });
    if (candidate) {
      const attempts = Number(candidate.attempts || 0) + 1;
      if (attempts >= 5) await db.collection("password_reset_codes").deleteOne({ _id: candidate._id });
      else await db.collection("password_reset_codes").updateOne({ _id: candidate._id }, { $set: { attempts } });
    }
    return NextResponse.json({ error: "The recovery code is invalid or expired. Request a new code if needed." }, { status: 400, headers: { "Cache-Control": "no-store" } });
  }
  if (Number(record.attempts || 0) >= 5) {
    await db.collection("password_reset_codes").deleteOne({ _id: record._id });
    return NextResponse.json({ error: "Too many incorrect attempts. Request a new code." }, { status: 429, headers: { "Cache-Control": "no-store", "Retry-After": "600" } });
  }
  const consumed = await db.collection("password_reset_codes").deleteOne({ _id: record._id, codeHash, expiresAt: { $gt: now } });
  if (!consumed.deletedCount) return NextResponse.json({ error: "This recovery code has already been used. Request a new one." }, { status: 400, headers: { "Cache-Control": "no-store" } });

  const passwordHash = await hashPassword(password);
  const updated = await db.collection("users").updateOne({ _id: record.userId, email }, { $set: { passwordHash, updatedAt: now }, $unset: { passwordResetRequired: "" } });
  if (!updated.matchedCount) return NextResponse.json({ error: "The account could not be updated. Request a new recovery code." }, { status: 400, headers: { "Cache-Control": "no-store" } });
  await db.collection("password_reset_tokens").deleteMany({ userId: record.userId });
  await db.collection("sessions").deleteMany({ userId: record.userId });
  return NextResponse.json({ ok: true, message: "Password reset successfully. You can now sign in with your new password." }, { headers: { "Cache-Control": "no-store" } });
}
