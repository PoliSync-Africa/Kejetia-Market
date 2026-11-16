import { NextResponse } from "next/server";
import { cookies } from "next/headers";
import { verifySignedGooglePayload } from "@/lib/google-oauth";

export const dynamic = "force-dynamic";
const PENDING_COOKIE = "kejetia_google_signup_pending";

export async function GET() {
  const secret = process.env.AUTH_SECRET;
  const store = await cookies();
  const token = store.get(PENDING_COOKIE)?.value;
  if (!secret || secret.length < 32 || !token) {
    return NextResponse.json({ error: "No pending Google sign-up was found." }, { status: 404, headers: { "Cache-Control": "no-store" } });
  }
  const pending = verifySignedGooglePayload<{ email?: string; firstName?: string; surname?: string; picture?: string | null; expiresAt?: number }>(token, secret);
  if (!pending || !pending.email || !Number.isFinite(pending.expiresAt) || Number(pending.expiresAt) <= Date.now()) {
    const response = NextResponse.json({ error: "The Google sign-up session has expired. Please try again." }, { status: 410, headers: { "Cache-Control": "no-store" } });
    response.cookies.set(PENDING_COOKIE, "", { httpOnly: true, secure: process.env.NODE_ENV === "production", sameSite: "lax", path: "/api/auth/google/pending", maxAge: 0 });
    return response;
  }
  const response = NextResponse.json({
    email: pending.email,
    firstName: pending.firstName || "",
    surname: pending.surname || "",
    picture: pending.picture || null
  }, { headers: { "Cache-Control": "no-store" } });
  response.cookies.set(PENDING_COOKIE, "", { httpOnly: true, secure: process.env.NODE_ENV === "production", sameSite: "lax", path: "/api/auth/google/pending", maxAge: 0 });
  return response;
}
