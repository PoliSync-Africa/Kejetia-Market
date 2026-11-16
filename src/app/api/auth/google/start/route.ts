import { createHash, randomBytes } from "node:crypto";
import { NextResponse } from "next/server";
import { readJsonBodyLimited } from "@/lib/limited-json";
import { signGoogleState } from "@/lib/google-oauth";

export const dynamic = "force-dynamic";

const STATE_COOKIE = "kejetia_google_oauth_state";
const VERIFIER_COOKIE = "kejetia_google_oauth_verifier";
const LEGAL_VERSION = "2026-10-27";

export async function POST(request: Request) {
  const clientId = process.env.GOOGLE_CLIENT_ID;
  const redirectUri = process.env.GOOGLE_AUTH_REDIRECT_URI;
  const secret = process.env.AUTH_SECRET;
  if (!clientId || !redirectUri || !secret || secret.length < 32) {
    return NextResponse.json({ error: "Google sign-in is not configured yet." }, { status: 503, headers: { "Cache-Control": "no-store" } });
  }

  let callback: URL;
  let app: URL;
  try {
    callback = new URL(redirectUri);
    app = new URL(process.env.NEXT_PUBLIC_APP_URL || new URL(request.url).origin);
  } catch {
    return NextResponse.json({ error: "Google sign-in configuration is invalid." }, { status: 503, headers: { "Cache-Control": "no-store" } });
  }
  if ((process.env.NODE_ENV === "production" && (callback.protocol !== "https:" || app.protocol !== "https:"))) {
    return NextResponse.json({ error: "Google sign-in requires HTTPS in production." }, { status: 503, headers: { "Cache-Control": "no-store" } });
  }
  const origin = request.headers.get("origin");
  if (!origin || origin !== app.origin) {
    return NextResponse.json({ error: "Invalid sign-in request origin." }, { status: 403, headers: { "Cache-Control": "no-store" } });
  }

  const parsed = await readJsonBodyLimited(request, 2048);
  if (parsed.kind !== "ok" || !parsed.value || typeof parsed.value !== "object" || Array.isArray(parsed.value)) {
    return NextResponse.json({ error: "Invalid sign-in request." }, { status: 400, headers: { "Cache-Control": "no-store" } });
  }
  const body = parsed.value as Record<string, unknown>;
  const intent = body.intent === "signup" ? "signup" : body.intent === "signin" ? "signin" : null;
  if (!intent) return NextResponse.json({ error: "Choose sign-in or sign-up first." }, { status: 400, headers: { "Cache-Control": "no-store" } });
  if (intent === "signup" && (body.legalConsent !== true || body.legalVersion !== LEGAL_VERSION)) {
    return NextResponse.json({ error: "Accept the current Terms and Conditions before starting Google sign-up." }, { status: 400, headers: { "Cache-Control": "no-store" } });
  }

  const nonce = randomBytes(32).toString("base64url");
  const codeVerifier = randomBytes(32).toString("base64url");
  const codeChallenge = createHash("sha256").update(codeVerifier).digest("base64url");
  const now = Math.floor(Date.now() / 1000);
  const state = signGoogleState({ nonce, intent, issuedAt: now, legalVersion: intent === "signup" ? LEGAL_VERSION : null }, secret);
  const authorizationUrl = new URL("https://accounts.google.com/o/oauth2/v2/auth");
  authorizationUrl.search = new URLSearchParams({
    client_id: clientId,
    redirect_uri: callback.toString(),
    response_type: "code",
    scope: "openid email profile",
    state,
    nonce,
    code_challenge: codeChallenge,
    code_challenge_method: "S256",
    prompt: "select_account"
  }).toString();

  const response = NextResponse.json({ url: authorizationUrl.toString() }, { headers: { "Cache-Control": "no-store" } });
  response.cookies.set(STATE_COOKIE, nonce, {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    path: "/api/auth/google",
    maxAge: 600
  });
  response.cookies.set(VERIFIER_COOKIE, codeVerifier, {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    path: "/api/auth/google",
    maxAge: 600
  });
  return response;
}
