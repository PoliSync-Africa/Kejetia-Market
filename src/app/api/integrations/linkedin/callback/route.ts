import { timingSafeEqual } from "node:crypto";
import { cookies } from "next/headers";
import { NextResponse } from "next/server";
import { getDatabase } from "@/lib/mongodb";
import { getCurrentSuperAdmin } from "@/lib/super-admin-auth";
import { getAuthAppOrigin } from "@/lib/auth-app-url";
import { encryptLinkedInAccessToken } from "@/lib/linkedin-integration";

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

function sameSecret(left: string, right: string): boolean {
  const a = Buffer.from(left);
  const b = Buffer.from(right);
  return a.length === b.length && timingSafeEqual(a, b);
}

function redirectResult(result: "connected" | "error") {
  const url = new URL("/super-admin", getAuthAppOrigin());
  url.searchParams.set("linkedin", result);
  return NextResponse.redirect(url, { status: 303, headers: NO_STORE });
}

export async function GET(request: Request) {
  const store = await cookies();
  const expectedState = store.get(STATE_COOKIE)?.value || "";
  store.set(STATE_COOKIE, "", {
    httpOnly: true,
    secure: true,
    sameSite: "lax",
    path: "/api/integrations/linkedin",
    maxAge: 0
  });

  const url = new URL(request.url);
  const returnedState = url.searchParams.get("state") || "";
  const code = url.searchParams.get("code") || "";
  const providerError = url.searchParams.get("error");

  if (!expectedState || !returnedState || !sameSecret(expectedState, returnedState)) {
    return NextResponse.json({ error: "LinkedIn authorization state validation failed. Start the connection again." }, { status: 400, headers: NO_STORE });
  }
  if (providerError || !code || code.length > 4096) return redirectResult("error");

  const admin = await getCurrentSuperAdmin({ requireRecentMfa: true });
  if (!admin) {
    return NextResponse.json({ error: "Super Admin access with recent MFA is required. Sign in and start the connection again." }, { status: 403, headers: NO_STORE });
  }

  const clientId = process.env.LINKEDIN_CLIENT_ID?.trim();
  const clientSecret = process.env.LINKEDIN_CLIENT_SECRET;
  const redirectUri = configuredRedirectUri();
  if (!clientId || !clientSecret || !redirectUri || !process.env.LINKEDIN_TOKEN_ENCRYPTION_KEY) {
    return NextResponse.json({ error: "LinkedIn OAuth is not fully configured." }, { status: 503, headers: NO_STORE });
  }

  try {
    const tokenResponse = await fetch("https://www.linkedin.com/oauth/v2/accessToken", {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body: new URLSearchParams({
        grant_type: "authorization_code",
        code,
        client_id: clientId,
        client_secret: clientSecret,
        redirect_uri: redirectUri
      }),
      cache: "no-store",
      signal: AbortSignal.timeout(10000)
    });
    if (!tokenResponse.ok) return redirectResult("error");

    const tokenData: unknown = await tokenResponse.json();
    if (!tokenData || typeof tokenData !== "object") return redirectResult("error");
    const data = tokenData as { access_token?: unknown; expires_in?: unknown; scope?: unknown };
    if (
      typeof data.access_token !== "string" ||
      !data.access_token ||
      typeof data.expires_in !== "number" ||
      !Number.isFinite(data.expires_in) ||
      data.expires_in < 60 ||
      data.expires_in > 31536000
    ) return redirectResult("error");

    const encryptedAccessToken = encryptLinkedInAccessToken(data.access_token);
    const connectedAt = new Date();
    const expiresAt = new Date(connectedAt.getTime() + data.expires_in * 1000);
    const db = await getDatabase();
    await db.collection("external_integrations").updateOne(
      { provider: "linkedin", purpose: "social_publishing" },
      {
        $set: {
          provider: "linkedin",
          purpose: "social_publishing",
          encryptedAccessToken,
          tokenExpiresAt: expiresAt,
          grantedScopes: typeof data.scope === "string" ? data.scope.split(/\s+/).filter(Boolean) : [],
          connectedAt,
          connectedBy: String(admin._id),
          updatedAt: connectedAt
        },
        $setOnInsert: { createdAt: connectedAt }
      },
      { upsert: true }
    );

    return redirectResult("connected");
  } catch {
    // Never log provider payloads, OAuth codes, access tokens, or client secrets.
    return redirectResult("error");
  }
}
