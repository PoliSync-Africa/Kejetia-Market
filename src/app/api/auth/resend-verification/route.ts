import { createHash, randomInt } from "node:crypto";
import { NextResponse } from "next/server";
import { getDatabase } from "@/lib/mongodb";
import { sendBrevoEmail } from "@/lib/brevo-email";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

export async function POST(request: Request) {
  if (!process.env.MONGODB_URI) return NextResponse.json({ error: "Account service is not configured." }, { status: 503, headers: { "Cache-Control": "no-store" } });
  const body = await request.json().catch(() => null);
  const email = typeof body?.email === "string" ? body.email.trim().toLowerCase() : "";
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return NextResponse.json({ error: "Enter a valid email address." }, { status: 400, headers: { "Cache-Control": "no-store" } });

  const db = await getDatabase();
  const now = new Date();
  const user = await db.collection("users").findOne({ email, emailVerificationRequired: true }, { projection: { _id: 1, firstName: 1 } });
  if (!user) return NextResponse.json({ message: "If the account needs verification, a new code will be sent." }, { headers: { "Cache-Control": "no-store" } });

  const prior = await db.collection("email_verification_codes").findOne({ email });
  if (prior?.lastSentAt && now.getTime() - new Date(prior.lastSentAt).getTime() < 60_000) {
    return NextResponse.json({ error: "Please wait one minute before requesting another code." }, { status: 429, headers: { "Cache-Control": "no-store", "Retry-After": "60" } });
  }
  if (prior?.windowStart && now.getTime() - new Date(prior.windowStart).getTime() < 60 * 60_000 && Number(prior.resendCount || 0) >= 3) {
    return NextResponse.json({ error: "You have requested too many codes. Try again in an hour." }, { status: 429, headers: { "Cache-Control": "no-store", "Retry-After": "3600" } });
  }

  const code = String(randomInt(0, 1_000_000)).padStart(6, "0");
  await db.collection("email_verification_codes").updateOne(
    { email },
    { $set: { userId: user._id, codeHash: createHash("sha256").update(code).digest("hex"), expiresAt: new Date(now.getTime() + 10 * 60_000), attempts: 0, lastSentAt: now, windowStart: prior?.windowStart && now.getTime() - new Date(prior.windowStart).getTime() < 60 * 60_000 ? prior.windowStart : now, resendCount: prior?.windowStart && now.getTime() - new Date(prior.windowStart).getTime() < 60 * 60_000 ? Number(prior.resendCount || 0) + 1 : 1 } },
    { upsert: true }
  );
  try {
    await sendBrevoEmail({ to: email, subject: "Your Kejetia Market verification code", textContent: `Your Kejetia Market verification code is ${code}. It expires in 10 minutes. Do not share this code.`, htmlContent: `<p>Hello ${String(user.firstName || "there").replace(/[&<>"]/g, "")},</p><p>Your Kejetia Market verification code is:</p><p style="font-size:28px;font-weight:bold;letter-spacing:6px">${code}</p><p>This code expires in 10 minutes. Do not share it with anyone.</p>` });
  } catch {
    await db.collection("email_verification_codes").deleteOne({ email });
    return NextResponse.json({ error: "We could not send the verification email. Please try again later." }, { status: 503, headers: { "Cache-Control": "no-store" } });
  }
  return NextResponse.json({ message: "If the account needs verification, a new code will be sent." }, { headers: { "Cache-Control": "no-store" } });
}
