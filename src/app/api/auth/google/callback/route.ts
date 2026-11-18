import { ObjectId } from "mongodb";
import { NextResponse } from "next/server";
import { cookies } from "next/headers";
import { getDatabase } from "@/lib/mongodb";
import { createSession, destroySession } from "@/lib/auth";
import { destroySuperAdminSession } from "@/lib/super-admin-auth";
import { signGoogleState, verifyGoogleIdToken, verifySignedGooglePayload } from "@/lib/google-oauth";
import { getAuthAppOrigin } from "@/lib/auth-app-url";
import { createAccountMfaChallenge, setAccountMfaChallengeCookie } from "@/lib/account-mfa";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

const STATE_COOKIE = "kejetia_google_oauth_state";
const VERIFIER_COOKIE = "kejetia_google_oauth_verifier";
const PENDING_COOKIE = "kejetia_google_signup_pending";
const LEGAL_VERSION = "2026-10-27";

function accountRedirect(_request: Request, result: string) {
  const url = new URL("/account", getAuthAppOrigin());
  url.searchParams.set("google", result);
  return NextResponse.redirect(url);
}

export async function GET(request: Request) {
  const url = new URL(request.url);
  const code = url.searchParams.get("code");
  const state = url.searchParams.get("state");
  const oauthError = url.searchParams.get("error");
  const store = await cookies();
  const stateCookie = store.get(STATE_COOKIE)?.value;
  const codeVerifier = store.get(VERIFIER_COOKIE)?.value;
  const secret = process.env.AUTH_SECRET;
  const clientId = process.env.GOOGLE_CLIENT_ID;
  const clientSecret = process.env.GOOGLE_CLIENT_SECRET;
  const redirectUri = process.env.GOOGLE_AUTH_REDIRECT_URI;

  const clearState = (response: NextResponse) => {
    response.cookies.set(STATE_COOKIE, "", { httpOnly: true, secure: process.env.NODE_ENV === "production", sameSite: "lax", path: "/api/auth/google", maxAge: 0 });
    response.cookies.set(VERIFIER_COOKIE, "", { httpOnly: true, secure: process.env.NODE_ENV === "production", sameSite: "lax", path: "/api/auth/google", maxAge: 0 });
    return response;
  };
  if (oauthError) return clearState(accountRedirect(request, "cancelled"));
  if (!code || !state || !stateCookie || !codeVerifier || !secret || secret.length < 32 || !clientId || !clientSecret || !redirectUri) {
    return clearState(accountRedirect(request, "error"));
  }

  const payload = verifySignedGooglePayload<{ nonce?: string; intent?: string; issuedAt?: number; legalVersion?: string | null }>(state, secret);
  if (!payload || payload.nonce !== stateCookie || !["signin", "signup"].includes(payload.intent || "") ||
      !Number.isFinite(payload.issuedAt) || Math.abs(Math.floor(Date.now() / 1000) - Number(payload.issuedAt)) > 600 ||
      (payload.intent === "signup" && payload.legalVersion !== LEGAL_VERSION)) {
    return clearState(accountRedirect(request, "state"));
  }

  try {
    const tokenResponse = await fetch("https://oauth2.googleapis.com/token", {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body: new URLSearchParams({ code, client_id: clientId, client_secret: clientSecret, redirect_uri: redirectUri, code_verifier: codeVerifier, grant_type: "authorization_code" }),
      cache: "no-store",
      signal: AbortSignal.timeout(10000)
    });
    const tokenData: { id_token?: string } = await tokenResponse.json();
    if (!tokenResponse.ok || typeof tokenData.id_token !== "string") return clearState(accountRedirect(request, "error"));
    const identity = await verifyGoogleIdToken(tokenData.id_token, clientId);
    if (!identity || identity.nonce !== payload.nonce) return clearState(accountRedirect(request, "verification"));

    const db = await getDatabase();
    // Google sign-in must use an explicit, previously linked provider subject.
    // Never link accounts just because their email addresses happen to match.
    const user = await db.collection("users").findOne({ googleSubject: identity.sub });
    if (user && typeof user.email === "string" && user.email.toLowerCase() !== identity.email) {
      return clearState(accountRedirect(request, "account"));
    }

    if (!user && payload.intent === "signin") {
      return clearState(accountRedirect(request, "signup-required"));
    }

    if (!user && payload.intent === "signup") {
      const existingEmailAccount = await db.collection("users").findOne({ email: identity.email });
      if (existingEmailAccount) {
        return clearState(accountRedirect(request, "account-exists"));
      }
      const pendingPayload = signGoogleState({
        sub: identity.sub,
        email: identity.email,
        firstName: (identity.given_name || identity.name || "Google user").trim().slice(0, 60),
        surname: (identity.family_name || "").trim().slice(0, 60),
        picture: typeof identity.picture === "string" && identity.picture.startsWith("https://") ? identity.picture : null,
        expiresAt: Date.now() + 10 * 60 * 1000
      }, secret);
      const response = accountRedirect(request, "prefill");
      response.cookies.set(PENDING_COOKIE, pendingPayload, {
        httpOnly: true,
        secure: process.env.NODE_ENV === "production",
        sameSite: "lax",
        path: "/api",
        maxAge: 600
      });
      return clearState(response);
    }

    // The signup paths above return before reaching existing-account checks.
    // Keep an explicit null guard so TypeScript can narrow the user safely.
    if (!user) return clearState(accountRedirect(request, "signup-required"));

    if (user.disabledAt || user.suspendedAt || (user.deletionRequestedAt && user.scheduledDeletionAt)) {
      return clearState(accountRedirect(request, "account"));
    }
    if (user.role === "admin" || user.role === "super_admin" || !["buyer", "seller", "staff"].includes(user.role)) {
      return clearState(accountRedirect(request, "account"));
    }
    if (user.emailVerificationRequired === true && !user.emailVerifiedAt) {
      return clearState(accountRedirect(request, "verify-email"));
    }
    if (user.advertiserAccount === true && user.verified !== true && !user.emailVerifiedAt) {
      return clearState(accountRedirect(request, "verify-email"));
    }
    if (user.googleSubject && user.googleSubject !== identity.sub) {
      return clearState(accountRedirect(request, "account"));
    }

    await db.collection("users").updateOne(
      { _id: user._id, $or: [{ googleSubject: { $exists: false } }, { googleSubject: identity.sub }] },
      { $set: { googleSubject: identity.sub, updatedAt: new Date() } }
    );
    // Google OAuth is a standard-user flow; never retain a privileged browser session.
    await destroySuperAdminSession();
    if (user.accountMfaEnabledAt) {
      // Completing Google OAuth proves the first factor only. Do not issue a marketplace session yet.
      const challengeToken = await createAccountMfaChallenge(db, user._id as ObjectId, "google");
      await destroySession();
      const response = accountRedirect(request, "mfa-required");
      response.cookies.set(PENDING_COOKIE, "", { httpOnly: true, secure: process.env.NODE_ENV === "production", sameSite: "lax", path: "/api/auth/google/pending", maxAge: 0 });
      setAccountMfaChallengeCookie(response, challengeToken);
      return clearState(response);
    }
    await createSession(user._id as ObjectId);
    const response = accountRedirect(request, "success");
    response.cookies.set(PENDING_COOKIE, "", { httpOnly: true, secure: process.env.NODE_ENV === "production", sameSite: "lax", path: "/api/auth/google/pending", maxAge: 0 });
    return clearState(response);
  } catch {
    return clearState(accountRedirect(request, "error"));
  }
}
