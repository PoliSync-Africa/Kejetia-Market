import { NextResponse } from "next/server";
import { getCurrentUser, verifyPassword } from "@/lib/auth";
import { getDatabase } from "@/lib/mongodb";

export const dynamic = "force-dynamic";
const NO_STORE = { "Cache-Control": "no-store" };

export async function POST(request: Request) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "Sign in to verify your password." }, { status: 401, headers: NO_STORE });
  const raw = await request.text();
  if (raw.length > 4096) return NextResponse.json({ error: "Request too large." }, { status: 413, headers: NO_STORE });
  let body: unknown;
  try { body = JSON.parse(raw); } catch { return NextResponse.json({ error: "Invalid request." }, { status: 400, headers: NO_STORE }); }
  if (!body || typeof body !== "object" || Array.isArray(body) || typeof (body as { password?: unknown }).password !== "string") {
    return NextResponse.json({ error: "Enter your current account password." }, { status: 400, headers: NO_STORE });
  }
  const password = (body as { password: string }).password;
  if (!password || password.length > 1024) return NextResponse.json({ error: "Enter your current account password." }, { status: 400, headers: NO_STORE });
  const db = await getDatabase();
  const account = await db.collection("users").findOne({ _id: user._id }, { projection: { passwordHash: 1 } });
  if (!account || typeof account.passwordHash !== "string" || !(await verifyPassword(password, account.passwordHash))) {
    return NextResponse.json({ error: "The password is incorrect." }, { status: 403, headers: NO_STORE });
  }
  return NextResponse.json({ ok: true }, { headers: NO_STORE });
}
