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

  if (!user || user.disabledAt || typeof user.passwordHash !== "string" || !(await verifyPassword(password, user.passwordHash))) {
    return NextResponse.json({ error: "Invalid credentials." }, { status: 401 });
  }

  if (user.deactivatedAt) await db.collection("users").updateOne({ _id: user._id }, { $unset: { deactivatedAt: "" }, $set: { updatedAt: new Date() } });\n  await createSession(user._id);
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
