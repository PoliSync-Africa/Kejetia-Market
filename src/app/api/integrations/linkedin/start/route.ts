import { randomBytes } from "node:crypto";
import { cookies } from "next/headers";
import { NextResponse } from "next/server";
import { getCurrentSuperAdmin } from "@/lib/super-admin-auth";
import { getAuthAppOrigin } from "@/lib/auth-app-url";

export const dynamic = "force-dynamic";
const STATE_COOKIE = "kejetia_linkedin_oauth_state";
const NO_STORE = { "Cache-Control": "no-store" };

function configuredRedirectUri(): string | null {
  const value = process.env.LINKEDIN_REDIRECT_URI?.trim();
  if (!value) return null;
  try {
    const url = new URL(value);
    if (url.protocol !== "https:" || url.username || url.password || url.hash) return null;
    return url.toString();
  } catch {
    return null;
  }
}

export async function GET() {
  const admin = await getCurrentSuperAdmin({ requireRecentMfa: true });
  if (!admin) {
    return NextResponse.json({ error: "Super Admin access with recent MFA is required." }, { status: 403, headers: NO_STORE });
  }

  const clientId = process.env.LINKEDIN_CLIENT_ID?.trim();
  const redirectUri = configuredRedirectUri();
  if (!clientId || !redirectUri) {
    return NextResponse.json({ error: "LinkedIn OAuth is not configured. Contact the system administrator." }, { status: 503, headers: NO_STORE });
  }

  const scopes = (process.env.LINKEDIN_SCOPES || "w_member_social")
    .split(/\s+/)
    .filter(Boolean);
  const allowedScopes = new Set(["w_member_social", "w_organization_social", "openid", "profile", "email"]);
  if (scopes.length === 0 || scopes.some((scope) => !allowedScopes.has(scope))) {
    return NextResponse.json({ error: "LinkedIn OAuth scopes are invalid." }, { status: 503, headers: NO_STORE });
  }

  const state = randomBytes(32).toString("base64url");
  const store = await cookies();
  store.set(STATE_COOKIE, state, {
    httpOnly: true,
    secure: true,
    sameSite: "lax",
    path: "/api/integrations/linkedin",
    maxAge: 600
  });

  const authorizationUrl = new URL("https://www.linkedin.com/oauth/v2/authorization");
  authorizationUrl.searchParams.set("response_type", "code");
  authorizationUrl.searchParams.set("client_id", clientId);
  authorizationUrl.searchParams.set("redirect_uri", redirectUri);
  authorizationUrl.searchParams.set("state", state);
  authorizationUrl.searchParams.set("scope", scopes.join(" "));

  return NextResponse.redirect(authorizationUrl, { status: 302, headers: NO_STORE });
}
