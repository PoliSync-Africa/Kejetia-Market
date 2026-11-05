import { createHash } from "node:crypto";
import { NextResponse } from "next/server";
import { readJsonBodyLimited } from "@/lib/limited-json";
import { getDatabase } from "@/lib/mongodb";
import { hashPassword } from "@/lib/auth";
import { hashEmailVerificationCode } from "@/lib/brevo-email";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

export async function POST(request: Request) {
  if (!process.env.MONGODB_URI) return NextResponse.json({ error: "Account service is not configured." }, { status: 503, headers: { "Cache-Control": "no-store" } });
  const parsedBody = await readJsonBodyLimited(request, 16 * 1024);
  if (parsedBody.kind === "too_large") {
    return NextResponse.json({ error: "Request body is too large." }, { status: 413, headers: { "Cache-Control": "no-store" } });
  }
  if (parsedBody.kind !== "ok" || !parsedBody.value || typeof parsedBody.value !== "object" || Array.isArray(parsedBody.value)) {
    return NextResponse.json({ error: "Invalid request body." }, { status: 400, headers: { "Cache-Control": "no-store" } });
  }
  const body = parsedBody.value as Record<string, unknown>;
  const email = typeof body?.email === "string" ? body.email.trim().toLowerCase() : "";
  const code = typeof body?.code === "string" ? body.code.trim() : "";
  const password = typeof body?.password === "string" ? body.password : "";
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || !/^\d{6}$/.test(code)) return NextResponse.json({ error: "Enter the email address and six-digit recovery code." }, { status: 400, headers: { "Cache-Control": "no-store" } });
  if (password.length < 8 || password.length > 128) return NextResponse.json({ error: "Password must be 8–128 characters." }, { status: 400, headers: { "Cache-Control": "no-store" } });

  const db = await getDatabase();
  const now = new Date();
  const forwardedFor = request.headers.get("x-forwarded-for")?.split(",").map((value) => value.trim()).filter(Boolean) || [];
  const clientIp = request.headers.get("x-real-ip")?.trim() || forwardedFor[forwardedFor.length - 1] || "unknown";
  const ipKey = createHash("sha256").update("password-reset-verify-ip:" + clientIp).digest("hex");
  const windowMs = 60 * 60 * 1000;
  const cutoff = new Date(now.getTime() - windowMs);
  const limits = db.collection<{ key: string; count: number; windowStart: Date; expiresAt: Date }>("auth_rate_limits");
  await limits.updateOne({ key: ipKey }, [{
    $set: {
      windowStart: { $cond: [{ $gt: ["$windowStart", cutoff] }, "$windowStart", now] },
      count: { $cond: [{ $gt: ["$windowStart", cutoff] }, { $add: [{ $ifNull: ["$count", 0] }, 1] }, 1] },
      expiresAt: new Date(now.getTime() + windowMs)
    }
  }], { upsert: true });
  const ipLimit = await limits.findOne({ key: ipKey }, { projection: { count: 1 } });
  if (Number(ipLimit?.count || 0) > 10) return NextResponse.json({ error: "Too many password recovery attempts. Please try again in an hour." }, { status: 429, headers: { "Cache-Control": "no-store", "Retry-After": "3600" } });
  const codeHash = hashEmailVerificationCode(code);
  const record = await db.collection("password_reset_codes").findOne({ email, codeHash, expiresAt: { $gt: now } });
  if (!record) {
    const candidate = await db.collection("password_reset_codes").findOne({ email, expiresAt: { $gt: now } });
    if (candidate) {
      // Atomic increment prevents parallel guesses from losing attempt updates.
      const attemptUpdate = await db.collection("password_reset_codes").updateOne(
        {
          _id: candidate._id,
          expiresAt: { $gt: now },
          $or: [
            { attempts: { $lt: 5 } },
            { attempts: { $exists: false } },
            { attempts: null }
          ]
        },
        { $inc: { attempts: 1 } }
      );
      if (attemptUpdate.modifiedCount) {
        const updatedRecord = await db.collection("password_reset_codes").findOne(
          { _id: candidate._id },
          { projection: { attempts: 1 } }
        );
        if (Number(updatedRecord?.attempts || 0) >= 5) {
          await db.collection("password_reset_codes").deleteOne({ _id: candidate._id, attempts: { $gte: 5 } });
        }
      } else {
        await db.collection("password_reset_codes").deleteOne({ _id: candidate._id, attempts: { $gte: 5 } });
      }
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
