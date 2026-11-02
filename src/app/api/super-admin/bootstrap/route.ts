import { createHash, timingSafeEqual } from "node:crypto";
import { NextResponse } from "next/server";
import { cleanEmail, hashPassword } from "@/lib/auth";
import { createSuperAdminSession } from "@/lib/super-admin-auth";
import { getDatabase, getMongoClient } from "@/lib/mongodb";

export const dynamic = "force-dynamic";

const WINDOW_MS = 60 * 60 * 1000;

function matchesSecret(provided: string, configured: string) {
  const a = createHash("sha256").update(provided, "utf8").digest();
  const b = createHash("sha256").update(configured, "utf8").digest();
  return timingSafeEqual(a, b);
}

async function consumeBootstrapAttempt(db: Awaited<ReturnType<typeof getDatabase>>, key: string, now: Date) {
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
  return Number(record?.count || 0) <= 5;
}

export async function GET() {
  if (!process.env.MONGODB_URI) {
    return NextResponse.json({ error: "Database is not configured." }, { status: 503, headers: { "Cache-Control": "no-store" } });
  }
  const db = await getDatabase();
  const configured = await db.collection("super_admin_accounts").countDocuments({}) > 0;
  return NextResponse.json({ configured }, { headers: { "Cache-Control": "no-store" } });
}

export async function POST(request: Request) {
  if (!process.env.MONGODB_URI) {
    return NextResponse.json({ error: "Database is not configured." }, { status: 503, headers: { "Cache-Control": "no-store" } });
  }
  const configuredSecret = process.env.SUPER_ADMIN_BOOTSTRAP_SECRET || "";
  if (configuredSecret.length < 32) {
    return NextResponse.json({ error: "One-time Super Admin setup is not configured on the server." }, { status: 503, headers: { "Cache-Control": "no-store" } });
  }

  const db = await getDatabase();
  const now = new Date();
  const ip = request.headers.get("x-real-ip") || request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || "unknown";
  const ipKey = createHash("sha256").update("super-admin-bootstrap:" + ip).digest("hex");
  if (!(await consumeBootstrapAttempt(db, ipKey, now))) {
    return NextResponse.json({ error: "Too many setup attempts. Try again later." }, {
      status: 429,
      headers: { "Cache-Control": "no-store", "Retry-After": "3600" }
    });
  }

  const providedSecret = request.headers.get("x-super-admin-bootstrap-key") || "";
  if (!matchesSecret(providedSecret, configuredSecret)) {
    return NextResponse.json({ error: "Setup authorization failed." }, { status: 401, headers: { "Cache-Control": "no-store" } });
  }

  const body = await request.json().catch(() => null);
  const firstName = typeof body?.firstName === "string" ? body.firstName.trim().slice(0, 60) : "";
  const surname = typeof body?.surname === "string" ? body.surname.trim().slice(0, 60) : "";
  const email = cleanEmail(body?.email);
  const password = typeof body?.password === "string" ? body.password : "";
  if (!firstName || !surname || !email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    return NextResponse.json({ error: "Enter a valid name and email address." }, { status: 400, headers: { "Cache-Control": "no-store" } });
  }
  if (password.length < 14 || password.length > 128) {
    return NextResponse.json({ error: "Use a unique Super Admin password between 14 and 128 characters." }, { status: 400, headers: { "Cache-Control": "no-store" } });
  }

  const passwordHash = await hashPassword(password);
  const client = await getMongoClient();
  const session = client.startSession();
  let created = false;
  try {
    await session.withTransaction(async () => {
      created = false;
      const accounts = db.collection("super_admin_accounts");
      const existing = await accounts.countDocuments({}, { session });
      if (existing > 0) return;

      await accounts.insertOne({
        _id: "primary",
        firstName,
        surname,
        email,
        passwordHash,
        status: "active",
        createdAt: now,
        updatedAt: now,
        bootstrapUsedAt: now
      }, { session });

      await db.collection("admin_audit_log").insertOne({
        actorId: "primary",
        actorType: "super_admin",
        action: "super_admin_bootstrapped",
        targetType: "super_admin_account",
        createdAt: now,
        credentialsLogged: false
      }, { session });
      created = true;
    });
  } catch (error) {
    const code = error && typeof error === "object" && "code" in error ? Number(error.code) : 0;
    if (code !== 11000) {
      console.error("Super Admin bootstrap failed.");
      return NextResponse.json({ error: "Could not safely create the Super Admin account." }, { status: 500, headers: { "Cache-Control": "no-store" } });
    }
  } finally {
    await session.endSession();
  }

  if (!created) {
    return NextResponse.json({ error: "A Super Admin account has already been provisioned. The one-time setup is closed." }, { status: 409, headers: { "Cache-Control": "no-store" } });
  }

  await createSuperAdminSession("primary");
  return NextResponse.json({ ok: true, message: "The separate Super Admin account was created successfully." }, { status: 201, headers: { "Cache-Control": "no-store" } });
}
