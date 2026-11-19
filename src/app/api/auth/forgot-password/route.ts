import { createHash, randomInt } from "node:crypto";
import { NextResponse } from "next/server";
import { readJsonBodyLimited } from "@/lib/limited-json";
import { getDatabase } from "@/lib/mongodb";
import { ensureEphemeralCodeIndexes } from "@/lib/ephemeral-code-indexes";
import { escapeHtml, hashEmailVerificationCode, sendBrevoEmail } from "@/lib/brevo-email";
import { getTrustedClientIp } from "@/lib/trusted-client-ip";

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
  const parsedBody = await readJsonBodyLimited(request, 16 * 1024);
  if (parsedBody.kind === "too_large") {
    return NextResponse.json({ error: "Request body is too large." }, { status: 413, headers: { "Cache-Control": "no-store" } });
  }
  if (parsedBody.kind !== "ok" || !parsedBody.value || typeof parsedBody.value !== "object" || Array.isArray(parsedBody.value)) {
    return NextResponse.json({ error: "Invalid request body." }, { status: 400, headers: { "Cache-Control": "no-store" } });
  }
  const body = parsedBody.value as Record<string, unknown>;
  const email = typeof body?.email === "string" ? body.email.trim().toLowerCase() : "";
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return NextResponse.json({ error: "Enter a valid email address." }, { status: 400, headers: { "Cache-Control": "no-store" } });

  const genericMessage = "If an account with that email exists, password recovery instructions will be sent shortly.";
  const trustedIp = getTrustedClientIp(request);
  if (process.env.NODE_ENV === "production" && !trustedIp) {
    return NextResponse.json({ message: genericMessage }, { status: 503, headers: { "Cache-Control": "no-store", "Retry-After": "60" } });
  }
  const db = await getDatabase();
  await ensureEphemeralCodeIndexes(db);
  const now = new Date();
  const emailKey = createHash("sha256").update(`password-reset-email:${email}`).digest("hex");
  const clientIp = trustedIp || "development";
  const ipKey = createHash("sha256").update(`password-reset-ip:${clientIp}`).digest("hex");
  const emailAllowed = await consumeResetAttempt(db, emailKey, 3, now);
  const ipAllowed = ipKey ? await consumeResetAttempt(db, ipKey, 10, now) : true;
  if (!emailAllowed || !ipAllowed) return NextResponse.json({ message: genericMessage }, { status: 200, headers: { "Cache-Control": "no-store" } });

  const user = await db.collection("users").findOne({ email, disabledAt: { $exists: false } }, { projection: { _id: 1, firstName: 1 } });
  if (!user) return NextResponse.json({ message: genericMessage }, { headers: { "Cache-Control": "no-store" } });

  const code = String(randomInt(0, 1_000_000)).padStart(6, "0");
  const codeHash = hashEmailVerificationCode(code);
  await db.collection("password_reset_codes").deleteMany({ userId: user._id });
  await db.collection("password_reset_codes").insertOne({
    userId: user._id, email, codeHash, attempts: 0, createdAt: now,
    expiresAt: new Date(now.getTime() + 10 * 60_000)
  });
  try {
    await sendBrevoEmail({
      to: email,
      subject: "Kejetia Online Mall — password recovery code",
      textContent: "Hello " + String(user.firstName || "there").split(/\\s+/)[0] + ",\\n\\nYour Kejetia Online Mall password recovery code is " + code + ". It expires in 10 minutes. If you did not request this, ignore this email. For your security, never share this OTP with anyone, including our staff.",
      htmlContent: '<p>Hello ' + escapeHtml(String(user.firstName || "there").split(/\s+/)[0]) + ',</p><p>Your Kejetia Online Mall password recovery code is:</p><p style="font-size:28px;font-weight:bold;letter-spacing:6px">' + code + '</p><p>This code expires in 10 minutes. For your security, never share this OTP with anyone, including our staff.</p><p>If you did not request this, you can ignore this email.</p><p>Kind regards,<br/>Kejetia Online Mall Support Team</p>'
    });
  } catch {
    await db.collection("password_reset_codes").deleteOne({ userId: user._id, codeHash });
    return NextResponse.json({ message: genericMessage }, { headers: { "Cache-Control": "no-store" } });
  }
  return NextResponse.json({ message: genericMessage }, { headers: { "Cache-Control": "no-store" } });
}
