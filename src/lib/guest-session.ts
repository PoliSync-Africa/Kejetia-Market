import { createHash, randomBytes, timingSafeEqual } from "node:crypto";

export const GUEST_SESSION_COOKIE = "km_guest_session";
export const GUEST_ORDER_ACCESS_COOKIE_PREFIX = "km_guest_order_";
export const GUEST_SESSION_MAX_AGE_SECONDS = 30 * 24 * 60 * 60;

export type GuestOrderAccessRecord = {
  [key: string]: unknown;
  guestSessionHash?: unknown;
  guestAccessTokenHash?: unknown;
  guestAccessExpiresAt?: unknown;
};

function readCookie(request: Request, name: string): string | null {
  const header = request.headers.get("cookie") || "";
  for (const part of header.split(";")) {
    const separator = part.indexOf("=");
    if (separator < 0) continue;
    const key = part.slice(0, separator).trim();
    if (key !== name) continue;
    const value = part.slice(separator + 1).trim();
    try {
      return decodeURIComponent(value);
    } catch {
      return null;
    }
  }
  return null;
}

function isToken(value: unknown): value is string {
  return typeof value === "string" && /^[A-Za-z0-9_-]{43}$/.test(value);
}

export function createGuestSessionToken(): string {
  return randomBytes(32).toString("base64url");
}

export function hashGuestSessionToken(token: string): string {
  return createHash("sha256").update(token).digest("hex");
}

export function getGuestSessionHash(request: Request): string | null {
  const token = readCookie(request, GUEST_SESSION_COOKIE);
  return isToken(token) ? hashGuestSessionToken(token) : null;
}

export function createGuestOrderAccessToken(): string {
  return randomBytes(32).toString("base64url");
}

export function hashGuestOrderAccessToken(token: string): string {
  return createHash("sha256").update(token).digest("hex");
}

export function isGuestOrderAuthorized(
  request: Request,
  orderId: string,
  order: GuestOrderAccessRecord
): boolean {
  if (!/^[a-f\d]{24}$/i.test(orderId)) return false;
  if (typeof order.guestAccessTokenHash !== "string" || !/^[a-f\d]{64}$/i.test(order.guestAccessTokenHash)) return false;

  const expiresAt = order.guestAccessExpiresAt instanceof Date
    ? order.guestAccessExpiresAt
    : new Date(String(order.guestAccessExpiresAt || ""));
  if (!Number.isFinite(expiresAt.getTime()) || expiresAt.getTime() <= Date.now()) return false;

  const sessionHash = getGuestSessionHash(request);
  if (sessionHash && typeof order.guestSessionHash === "string" && /^[a-f\d]{64}$/i.test(order.guestSessionHash)) {
    const expectedSession = Buffer.from(order.guestSessionHash, "hex");
    const actualSession = Buffer.from(sessionHash, "hex");
    if (expectedSession.length === actualSession.length && timingSafeEqual(expectedSession, actualSession)) return true;
  }

  const token = readCookie(request, GUEST_ORDER_ACCESS_COOKIE_PREFIX + orderId);
  if (!isToken(token)) return false;
  const expected = Buffer.from(order.guestAccessTokenHash, "hex");
  const actual = Buffer.from(hashGuestOrderAccessToken(token), "hex");
  return expected.length === actual.length && timingSafeEqual(expected, actual);
}

export function guestCookieIsSecure(): boolean {
  return process.env.NODE_ENV === "production";
}
