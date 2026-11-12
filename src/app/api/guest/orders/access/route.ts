import { NextResponse } from "next/server";
import { timingSafeEqual } from "node:crypto";
import { ObjectId } from "mongodb";
import { readJsonBodyLimited } from "@/lib/limited-json";
import { getDatabase } from "@/lib/mongodb";
import {
  GUEST_ORDER_ACCESS_COOKIE_PREFIX,
  GUEST_SESSION_MAX_AGE_SECONDS,
  guestCookieIsSecure,
  hashGuestOrderAccessToken
} from "@/lib/guest-session";

export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  const parsed = await readJsonBodyLimited(request, 16 * 1024);
  if (parsed.kind === "too_large") {
    return NextResponse.json({ error: "Request body is too large." }, { status: 413, headers: { "Cache-Control": "no-store" } });
  }
  if (parsed.kind !== "ok" || !parsed.value || typeof parsed.value !== "object" || Array.isArray(parsed.value)) {
    return NextResponse.json({ error: "Invalid request body." }, { status: 400, headers: { "Cache-Control": "no-store" } });
  }

  const body = parsed.value as Record<string, unknown>;
  const orderId = typeof body.orderId === "string" ? body.orderId : "";
  const token = typeof body.token === "string" ? body.token : "";
  if (!ObjectId.isValid(orderId) || !/^[A-Za-z0-9_-]{43}$/.test(token)) {
    return NextResponse.json({ error: "This order-access link is invalid or expired." }, { status: 400, headers: { "Cache-Control": "no-store" } });
  }

  const now = new Date();
  const db = await getDatabase();
  const order = await db.collection("orders").findOne(
    { _id: new ObjectId(orderId), guestAccessExpiresAt: { $gt: now }, guestEmail: { $type: "string" } },
    { projection: { _id: 1, guestAccessTokenHash: 1, guestAccessExpiresAt: 1, buyerId: 1 } }
  );
  if (!order || order.buyerId || typeof order.guestAccessTokenHash !== "string" || !/^[a-f\d]{64}$/i.test(order.guestAccessTokenHash)) {
    return NextResponse.json({ error: "This order-access link is invalid or expired." }, { status: 404, headers: { "Cache-Control": "no-store" } });
  }

  const expected = Buffer.from(order.guestAccessTokenHash, "hex");
  const actual = Buffer.from(hashGuestOrderAccessToken(token), "hex");
  if (expected.length !== actual.length || !timingSafeEqual(expected, actual)) {
    return NextResponse.json({ error: "This order-access link is invalid or expired." }, { status: 404, headers: { "Cache-Control": "no-store" } });
  }

  const remaining = Math.max(1, Math.min(
    GUEST_SESSION_MAX_AGE_SECONDS,
    Math.floor((new Date(order.guestAccessExpiresAt).getTime() - now.getTime()) / 1000)
  ));
  const response = NextResponse.json({ ok: true, orderId: order._id.toString() }, { headers: { "Cache-Control": "no-store" } });
  response.cookies.set(GUEST_ORDER_ACCESS_COOKIE_PREFIX + order._id.toString(), token, {
    httpOnly: true,
    secure: guestCookieIsSecure(),
    sameSite: "lax",
    path: "/",
    maxAge: remaining
  });
  return response;
}
