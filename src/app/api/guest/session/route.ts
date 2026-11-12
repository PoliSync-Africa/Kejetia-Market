import { NextResponse } from "next/server";
import {
  createGuestSessionToken,
  getGuestSessionHash,
  GUEST_SESSION_COOKIE,
  GUEST_SESSION_MAX_AGE_SECONDS,
  guestCookieIsSecure
} from "@/lib/guest-session";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  if (getGuestSessionHash(request)) {
    return NextResponse.json({ ok: true, mode: "guest" }, { headers: { "Cache-Control": "no-store" } });
  }

  const token = createGuestSessionToken();
  const response = NextResponse.json({ ok: true, mode: "guest" }, { headers: { "Cache-Control": "no-store" } });
  response.cookies.set(GUEST_SESSION_COOKIE, token, {
    httpOnly: true,
    secure: guestCookieIsSecure(),
    sameSite: "lax",
    path: "/",
    maxAge: GUEST_SESSION_MAX_AGE_SECONDS
  });
  return response;
}
