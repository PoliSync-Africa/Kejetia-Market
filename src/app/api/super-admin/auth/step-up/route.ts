import { createHash } from "node:crypto";
import { NextResponse } from "next/server";
import { getCurrentSuperAdmin, verifySuperAdminStepUp } from "@/lib/super-admin-auth";
import { getDatabase } from "@/lib/mongodb";
import { consumeAuthRateLimit } from "@/lib/auth-rate-limits";
import { getTrustedClientIp } from "@/lib/trusted-client-ip";
import { readJsonObjectLimited } from "@/lib/limited-json";

export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  const admin = await getCurrentSuperAdmin();
  if (!admin) return NextResponse.json({ error: "Sign in to the Super Admin account again." }, { status: 401, headers: { "Cache-Control": "no-store" } });
  const parsed = await readJsonObjectLimited(request, 8 * 1024);
  if (parsed.kind !== "ok" || !parsed.value || typeof parsed.value !== "object" || Array.isArray(parsed.value)) {
    return NextResponse.json({ error: "Provide your current password and a fresh authenticator or recovery code." }, { status: 400, headers: { "Cache-Control": "no-store" } });
  }
  const body = parsed.value as Record<string, unknown>;
  const password = typeof body.password === "string" ? body.password : "";
  const code = typeof body.code === "string" ? body.code.trim() : "";
  if (!password || password.length > 128 || !code || code.length > 64) {
    return NextResponse.json({ error: "Provide your current password and a fresh authenticator or recovery code." }, { status: 400, headers: { "Cache-Control": "no-store" } });
  }
  const db = await getDatabase();
  const ip = getTrustedClientIp(request) || "development";
  const key = createHash("sha256").update("super-admin-step-up:" + admin.email + ":" + ip).digest("hex");
  try {
    const verified = await verifySuperAdminStepUp(password, code);
    if (!verified) {
      const allowed = await consumeAuthRateLimit(db, key, 5, 15 * 60 * 1000, new Date());
      if (!allowed) return NextResponse.json({ error: "Too many failed verification attempts. Wait 15 minutes before trying again." }, { status: 429, headers: { "Cache-Control": "no-store", "Retry-After": "900" } });
      return NextResponse.json({ error: "Password or authenticator code is invalid. A code already used to sign in cannot be reused." }, { status: 401, headers: { "Cache-Control": "no-store" } });
    }
    await db.collection("auth_rate_limits").deleteOne({ key });
    return NextResponse.json({ ok: true, validForSeconds: 600, message: "Sensitive platform controls are unlocked for 10 minutes." }, { headers: { "Cache-Control": "no-store" } });
  } catch {
    return NextResponse.json({ error: "Step-up verification is temporarily unavailable." }, { status: 503, headers: { "Cache-Control": "no-store" } });
  }
}
