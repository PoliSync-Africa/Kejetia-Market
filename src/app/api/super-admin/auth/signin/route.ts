import { createHash } from "node:crypto";
import { NextResponse } from "next/server";
import { cleanEmail, verifyPassword } from "@/lib/auth";
import { createSuperAdminSession } from "@/lib/super-admin-auth";
import { getDatabase } from "@/lib/mongodb";
import { consumeAuthRateLimit } from "@/lib/auth-rate-limits";

export const dynamic = "force-dynamic";

type SuperAdminAccountRecord = {
  _id: "primary";
  email: string;
  status: string;
  passwordHash?: string;
  firstName?: string;
  surname?: string;
};

const WINDOW_MS = 15 * 60 * 1000;

export async function POST(request: Request) {
  if (!process.env.MONGODB_URI) {
    return NextResponse.json({ error: "Super Admin authentication is not configured." }, { status: 503, headers: { "Cache-Control": "no-store" } });
  }

  const body = await request.json().catch(() => null);
  const email = cleanEmail(body?.email || body?.identifier);
  const password = typeof body?.password === "string" ? body.password : "";
  if (!email || !password || password.length > 128) {
    return NextResponse.json({ error: "Invalid credentials." }, { status: 401, headers: { "Cache-Control": "no-store" } });
  }

  const db = await getDatabase();
  const now = new Date();
  const ip = request.headers.get("x-real-ip") || request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || "unknown";
  const emailKey = createHash("sha256").update("super-admin-email:" + email).digest("hex");
  const ipKey = createHash("sha256").update("super-admin-ip:" + ip).digest("hex");
  const [emailAllowed, ipAllowed] = await Promise.all([
    consumeAuthRateLimit(db, emailKey, 8, WINDOW_MS, now),
    consumeAuthRateLimit(db, ipKey, 20, WINDOW_MS, now)
  ]);
  if (!emailAllowed || !ipAllowed) {
    return NextResponse.json({ error: "Too many sign-in attempts. Please wait 15 minutes before trying again." }, {
      status: 429,
      headers: { "Cache-Control": "no-store", "Retry-After": "900" }
    });
  }

  const account = await db.collection<SuperAdminAccountRecord>("super_admin_accounts").findOne({ _id: "primary", email, status: "active" });
  if (!account || typeof account.passwordHash !== "string" || !(await verifyPassword(password, account.passwordHash))) {
    return NextResponse.json({ error: "Invalid credentials." }, { status: 401, headers: { "Cache-Control": "no-store" } });
  }

  await createSuperAdminSession("primary");
  return NextResponse.json({
    authenticated: true,
    superAdmin: {
      firstName: String(account.firstName || ""),
      surname: String(account.surname || ""),
      email: String(account.email || "")
    }
  }, { headers: { "Cache-Control": "no-store" } });
}
