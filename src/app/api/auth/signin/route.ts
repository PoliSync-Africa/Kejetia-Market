import { NextResponse } from "next/server";
import { getDatabase } from "@/lib/mongodb";
import { cleanEmail, cleanPhone, createSession, verifyPassword } from "@/lib/auth";

export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  if (!process.env.MONGODB_URI) return NextResponse.json({ error: "Account service is not configured." }, { status: 503 });

  const body = await request.json().catch(() => null);
  const identifier = typeof body?.identifier === "string" ? body.identifier.trim() : "";
  const password = typeof body?.password === "string" ? body.password : "";
  if (!identifier || !password) return NextResponse.json({ error: "Identifier and password are required." }, { status: 400 });

  const email = cleanEmail(identifier);
  const phone = cleanPhone(identifier);
  const db = await getDatabase();
  const user = await db.collection("users").findOne({ $or: [{ email }, { phone }] });

  const deletionPending = Boolean(user?.deletionRequestedAt && user?.scheduledDeletionAt && new Date(user.scheduledDeletionAt).getTime() > Date.now());
  if (!user || (user.disabledAt && !deletionPending) || typeof user.passwordHash !== "string" || !(await verifyPassword(password, user.passwordHash))) {
    return NextResponse.json({ error: "Invalid credentials." }, { status: 401 });
  }

  if (!["buyer", "seller", "staff", "super_admin"].includes(user.role)) {\n    return NextResponse.json({ error: "This account requires administrator review before access can be restored." }, { status: 403, headers: { "Cache-Control": "no-store" } });\n  }\n\n  if (user.deactivatedAt || deletionPending) {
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
      firstName: user.firstName,
      surname: user.surname,
      email: user.email || null,
      phone: user.phone || null,
      role: user.role,
      sellerStatus: user.sellerStatus || "not_seller"
    }
  }, { headers: { "Cache-Control": "no-store" } });
}
