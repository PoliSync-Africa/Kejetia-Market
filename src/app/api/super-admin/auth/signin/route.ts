import { createHash } from "node:crypto";
import { NextResponse } from "next/server";
import { cleanEmail, verifyPassword } from "@/lib/auth";
import { createSuperAdminSession } from "@/lib/super-admin-auth";
import { getDatabase } from "@/lib/mongodb";

export const dynamic = "force-dynamic";

const WINDOW_MS = 15 * 60 * 1000;

async function consumeAttempt(db: Awaited<ReturnType<typeof getDatabase>>, key: string, limit: number, now: Date) {
  const cutoff = new Date(now.getTime() - WINDOW_MS);
  const limits = db.collection<{ key: string; count: number; windowStart: Date; expiresAt: Date }>("auth_rate_limits");
  await limits.updateOne(
    { key },
    [{
      $set: {
        windowStart: { $cond: [{ $gt: ["$windowStart", cutoff] }, "$windowStart", now] },
        count: { $cond: [{ $gt: ["$windowStart", cutoff] }, { $add: [{ $ifNull: ["$count", 0] }, 1] }, 1] },
        expiresAt: new Date(now.getTime() + WINDOW_MS)
      }
    }],
    { upsert: true }
  );
  const record = await limits.findOne({ key }, { projection: { count: 1 } });
  return Number(record?.count || 0) <= limit;
}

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
    consumeAttempt(db, emailKey, 8, now),
    consumeAttempt(db, ipKey, 20, now)
  ]);
  if (!emailAllowed || !ipAllowed) {
    return NextResponse.json({ error: "Too many sign-in attempts. Please wait 15 minutes before trying again." }, {
      status: 429,
      headers: { "Cache-Control": "no-store", "Retry-After": "900" }
    });
  }

  const account = await db.collection("super_admin_accounts").findOne({ _id: "primary", email, status: "active" });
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
