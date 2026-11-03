import { createHash } from "node:crypto";
import { NextResponse } from "next/server";
import { getDatabase } from "@/lib/mongodb";
import { consumeAuthRateLimit } from "@/lib/auth-rate-limits";
import { cleanEmail, cleanPhone, createSession, verifyPassword } from "@/lib/auth";

export const dynamic = "force-dynamic";

const SIGNIN_WINDOW_MS = 15 * 60 * 1000;

export async function POST(request: Request) {
  if (!process.env.MONGODB_URI) return NextResponse.json({ error: "Account service is not configured." }, { status: 503 });

  const body = await request.json().catch(() => null);
  const identifier = typeof body?.identifier === "string" ? body.identifier.trim() : "";
  const password = typeof body?.password === "string" ? body.password : "";
  if (!identifier || !password) return NextResponse.json({ error: "Identifier and password are required." }, { status: 400 });

  const email = cleanEmail(identifier);
  const phone = cleanPhone(identifier);
  const db = await getDatabase();
  const now = new Date();
  const identifierKey = createHash("sha256").update(`identifier:${email || phone}`).digest("hex");
  const forwardedIp = request.headers.get("x-real-ip") || request.headers.get("x-forwarded-for")?.split(",")[0]?.trim();
  const ipKey = forwardedIp ? createHash("sha256").update(`ip:${forwardedIp}`).digest("hex") : "";
  const identifierAllowed = await consumeAuthRateLimit(db, identifierKey, 10, SIGNIN_WINDOW_MS, now);
  const ipAllowed = ipKey ? await consumeAuthRateLimit(db, ipKey, 30, SIGNIN_WINDOW_MS, now) : true;
  if (!identifierAllowed || !ipAllowed) {
    return NextResponse.json({ error: "Too many sign-in attempts. Please wait 15 minutes before trying again." }, { status: 429, headers: { "Cache-Control": "no-store", "Retry-After": "900" } });
  }
  const user = await db.collection("users").findOne({ $or: [{ email }, { phone }] });

  const deletionPending = Boolean(user?.deletionRequestedAt && user?.scheduledDeletionAt && new Date(user.scheduledDeletionAt).getTime() > Date.now());
  if (!user || (user.disabledAt && !deletionPending) || typeof user.passwordHash !== "string" || !(await verifyPassword(password, user.passwordHash))) {
    return NextResponse.json({ error: "Invalid credentials." }, { status: 401 });
  }

  if (!["buyer", "seller", "staff"].includes(user.role)) {
    return NextResponse.json({ error: "This account requires administrator review before access can be restored." }, { status: 403, headers: { "Cache-Control": "no-store" } });
  }

  if (user.deactivatedAt || deletionPending) {
    const now = new Date();
    await db.collection("users").updateOne(
      { _id: user._id },
      { $unset: { deactivatedAt: "", deletionRequestedAt: "", scheduledDeletionAt: "", disabledAt: "" }, $set: { updatedAt: now } }
    );
    if (deletionPending) await db.collection("account_lifecycle_events").insertOne({ userId: user._id, action: "deletion_cancelled_by_signin", createdAt: now });
  }
  await createSession(user._id);
  return NextResponse.json({
    user: {
      id: user._id.toString(),
      firstName: user.firstName,
      surname: user.surname,
      email: user.email || null,
      phone: user.phone || null,
      role: user.role,
      businessType: user.businessType || null,
      profilePhotoUrl: typeof user.profilePhotoUrl === "string" ? user.profilePhotoUrl : null,
      staffPermissions: Array.isArray(user.staffPermissions) ? user.staffPermissions.filter((permission: unknown) => permission === "advertising:review") : [],
      sellerStatus: user.sellerStatus || "not_seller",
      advertiserAccount: Boolean(user.advertiserAccount)
    }
  }, { headers: { "Cache-Control": "no-store" } });
}
