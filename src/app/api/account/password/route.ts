import { createHash } from "node:crypto";
import { NextResponse } from "next/server";
import { readJsonObjectLimited } from "@/lib/limited-json";
import { consumeAuthRateLimit } from "@/lib/auth-rate-limits";
import { destroySession, getCurrentUser, hashPassword, verifyPassword } from "@/lib/auth";
import { getDatabase, getMongoClient } from "@/lib/mongodb";
import { getTrustedClientIp } from "@/lib/trusted-client-ip";
import { recordSecurityEvent } from "@/lib/security-event-tracker";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

const NO_STORE = { "Cache-Control": "no-store" };
const PASSWORD_WINDOW_MS = 60 * 60 * 1000;

function errorResponse(error: string, status: number, retryAfter?: string) {
  return NextResponse.json(
    { error },
    { status, headers: { ...NO_STORE, ...(retryAfter ? { "Retry-After": retryAfter } : {}) } }
  );
}

export async function POST(request: Request) {
  if (!process.env.MONGODB_URI) return errorResponse("Account service is not configured.", 503);

  const trustedIp = getTrustedClientIp(request);
  if (process.env.NODE_ENV === "production" && !trustedIp) {
    return errorResponse("Password changes are temporarily unavailable. Please try again shortly.", 503, "60");
  }

  const parsed = await readJsonObjectLimited(request, 16 * 1024);
  if (parsed.kind === "too_large") return errorResponse("Request body is too large.", 413);
  if (parsed.kind !== "ok" || !parsed.value || typeof parsed.value !== "object" || Array.isArray(parsed.value)) {
    return errorResponse("Invalid request body.", 400);
  }

  const body = parsed.value as Record<string, unknown>;
  const currentPassword = typeof body.currentPassword === "string" ? body.currentPassword : "";
  const newPassword = typeof body.newPassword === "string" ? body.newPassword : "";
  const confirmPassword = typeof body.confirmPassword === "string" ? body.confirmPassword : "";
  if (!currentPassword || currentPassword.length > 128) return errorResponse("Enter your current password.", 400);
  if (newPassword.length < 8 || newPassword.length > 128) return errorResponse("Your new password must be 8–128 characters.", 400);
  if (newPassword !== confirmPassword) return errorResponse("The new passwords do not match.", 400);

  const user = await getCurrentUser();
  if (!user) return errorResponse("Sign in again to change your password.", 401);

  const db = await getDatabase();
  const now = new Date();
  const accountKey = createHash("sha256").update("account-password-change:" + user._id.toString()).digest("hex");
  const ipKey = createHash("sha256").update("account-password-change-ip:" + (trustedIp || "development")).digest("hex");
  const [accountAllowed, ipAllowed] = await Promise.all([
    consumeAuthRateLimit(db, accountKey, 6, PASSWORD_WINDOW_MS, now),
    consumeAuthRateLimit(db, ipKey, 20, PASSWORD_WINDOW_MS, now)
  ]);
  if (!accountAllowed || !ipAllowed) {
    return errorResponse("Too many password-change attempts. Please try again in an hour.", 429, "3600");
  }

  const account = await db.collection("users").findOne({ _id: user._id }, { projection: { passwordHash: 1 } });
  if (!account || typeof account.passwordHash !== "string") {
    return errorResponse("This account does not have a password yet. Use Password recovery to set one.", 400);
  }
  if (!(await verifyPassword(currentPassword, account.passwordHash))) {
    await recordSecurityEvent(db, {
      type: "auth.password_change_failed",
      severity: "medium",
      request,
      actorIdentifier: user._id.toString(),
      httpStatus: 403
    });
    return errorResponse("Your current password could not be verified.", 403);
  }
  if (await verifyPassword(newPassword, account.passwordHash)) {
    return errorResponse("Choose a new password that is different from your current password.", 400);
  }

  const passwordHash = await hashPassword(newPassword);
  const client = await getMongoClient();
  const session = client.startSession();
  try {
    await session.withTransaction(async () => {
      const updated = await db.collection("users").updateOne(
        { _id: user._id, passwordHash: account.passwordHash },
        { $set: { passwordHash, updatedAt: now }, $unset: { passwordResetRequired: "" } },
        { session }
      );
      if (updated.modifiedCount !== 1) throw new Error("PASSWORD_UPDATE_CONFLICT");

      // Password change signs the account out everywhere and invalidates any
      // outstanding email-recovery artefacts in the same transaction.
      await Promise.all([
        db.collection("sessions").deleteMany({ userId: user._id }, { session }),
        db.collection("password_reset_codes").deleteMany({ userId: user._id }, { session }),
        db.collection("password_reset_tokens").deleteMany({ userId: user._id }, { session })
      ]);
    });
  } catch (error) {
    if (error instanceof Error && error.message === "PASSWORD_UPDATE_CONFLICT") {
      return errorResponse("Your account changed during this request. Sign in again and retry.", 409);
    }
    return errorResponse("Your password could not be updated. Please try again.", 503);
  } finally {
    await session.endSession();
  }

  await destroySession();
  await recordSecurityEvent(db, {
    type: "auth.password_changed",
    severity: "high",
    request,
    actorIdentifier: user._id.toString(),
    httpStatus: 200
  });
  return NextResponse.json({
    ok: true,
    message: "Password updated. All sessions have been signed out; sign in again with your new password."
  }, { headers: NO_STORE });
}
