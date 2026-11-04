import { createHash, randomBytes } from "node:crypto";
import { NextResponse } from "next/server";
import { getDatabase } from "@/lib/mongodb";
import { sendBrevoEmail } from "@/lib/brevo-email";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

const RESET_WINDOW_MS = 60 * 60 * 1000;

async function consumeResetAttempt(db: Awaited<ReturnType<typeof getDatabase>>, key: string, limit: number, now: Date) {
  const cutoff = new Date(now.getTime() - RESET_WINDOW_MS);
  const limits = db.collection<{ key: string; count: number; windowStart: Date; expiresAt: Date }>("auth_rate_limits");
  await limits.updateOne(
    { key },
    [{
      $set: {
        windowStart: { $cond: [{ $gt: ["$windowStart", cutoff] }, "$windowStart", now] },
        count: { $cond: [{ $gt: ["$windowStart", cutoff] }, { $add: [{ $ifNull: ["$count", 0] }, 1] }, 1] },
        expiresAt: new Date(now.getTime() + RESET_WINDOW_MS)
      }
    }],
    { upsert: true }
  );
  const record = await limits.findOne({ key }, { projection: { count: 1 } });
  return Number(record?.count || 0) <= limit;
}

export async function POST(request: Request) {
  if (!process.env.MONGODB_URI) return NextResponse.json({ error: "Account service is not configured." }, { status: 503, headers: { "Cache-Control": "no-store" } });
  const body = await request.json().catch(() => null);
  const email = typeof body?.email === "string" ? body.email.trim().toLowerCase() : "";
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return NextResponse.json({ error: "Enter a valid email address." }, { status: 400, headers: { "Cache-Control": "no-store" } });

  const genericMessage = "If an account with that email exists, password recovery instructions will be sent shortly.";
  const db = await getDatabase();
  const now = new Date();
  const emailKey = createHash("sha256").update(`password-reset-email:${email}`).digest("hex");
  const forwardedIp = request.headers.get("x-real-ip") || request.headers.get("x-forwarded-for")?.split(",")[0]?.trim();
  const ipKey = forwardedIp ? createHash("sha256").update(`password-reset-ip:${forwardedIp}`).digest("hex") : "";
  const emailAllowed = await consumeResetAttempt(db, emailKey, 3, now);
  const ipAllowed = ipKey ? await consumeResetAttempt(db, ipKey, 10, now) : true;
  if (!emailAllowed || !ipAllowed) return NextResponse.json({ message: genericMessage }, { status: 200, headers: { "Cache-Control": "no-store" } });

  const user = await db.collection("users").findOne({ email, disabledAt: { $exists: false } }, { projection: { _id: 1, firstName: 1 } });
  if (!user) return NextResponse.json({ message: genericMessage }, { headers: { "Cache-Control": "no-store" } });

  const token = randomBytes(32).toString("base64url");
  const tokenHash = createHash("sha256").update(token).digest("hex");
  await db.collection("password_reset_tokens").deleteMany({ userId: user._id });
  await db.collection("password_reset_tokens").insertOne({ userId: user._id, tokenHash, createdAt: now, expiresAt: new Date(now.getTime() + 30 * 60_000) });
  const baseUrl = (process.env.NEXT_PUBLIC_APP_URL || "https://kejetiaonlinemall.com").replace(/\/$/, "");
  const resetUrl = `${baseUrl}/reset-password?token=${encodeURIComponent(token)}`;
  try {
    await sendBrevoEmail({
      to: email,
      subject: "Reset your Kejetia Market password",
      textContent: `Hello ${String(user.firstName || "there")}, use this link to reset your Kejetia Market password within 30 minutes: ${resetUrl}. If you did not request this, ignore this email.`,
      htmlContent: `<p>Hello ${String(user.firstName || "there").replace(/[&<>"]/g, "")},</p><p>We received a request to reset your Kejetia Market password.</p><p><a href="${resetUrl}">Reset your password</a></p><p>This link expires in 30 minutes and can only be used once. If you did not request a reset, ignore this email.</p>`
    });
  } catch {
    await db.collection("password_reset_tokens").deleteOne({ tokenHash });
    return NextResponse.json({ message: genericMessage }, { headers: { "Cache-Control": "no-store" } });
  }
  return NextResponse.json({ message: genericMessage }, { headers: { "Cache-Control": "no-store" } });
}
