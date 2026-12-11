import { createHmac, createPublicKey, timingSafeEqual, verify as verifySignature } from "node:crypto";

export type GoogleIdentity = {
  sub: string;
  email: string;
  email_verified: boolean;
  given_name?: string;
  family_name?: string;
  name?: string;
  picture?: string;
  aud: string | string[];
  iss: string;
  exp: number;
  iat: number;
  nonce?: string;
};

export function signGoogleState(payload: Record<string, unknown>, secret: string) {
  const encoded = Buffer.from(JSON.stringify(payload)).toString("base64url");
  const signature = createHmac("sha256", secret).update(encoded).digest("base64url");
  return `${encoded}.${signature}`;
}

export function verifySignedGooglePayload<T extends Record<string, unknown>>(token: string, secret: string): T | null {
  const [encoded, signature, extra] = token.split(".");
  if (!encoded || !signature || extra !== undefined) return null;
  const expected = createHmac("sha256", secret).update(encoded).digest();
  let supplied: Buffer;
  try { supplied = Buffer.from(signature, "base64url"); } catch { return null; }
  if (expected.length !== supplied.length || !timingSafeEqual(expected, supplied)) return null;
  try {
    const value: unknown = JSON.parse(Buffer.from(encoded, "base64url").toString("utf8"));
    return value && typeof value === "object" && !Array.isArray(value) ? value as T : null;
  } catch { return null; }
}

export async function verifyGoogleIdToken(token: string, clientId: string): Promise<GoogleIdentity | null> {
  const parts = token.split(".");
  if (parts.length !== 3 || parts.some(part => !part)) return null;
  let header: { alg?: string; kid?: string };
  let claims: GoogleIdentity;
  try {
    header = JSON.parse(Buffer.from(parts[0], "base64url").toString("utf8"));
    claims = JSON.parse(Buffer.from(parts[1], "base64url").toString("utf8"));
  } catch { return null; }
  if (header.alg !== "RS256" || typeof header.kid !== "string" || !header.kid) return null;

  try {
    const response = await fetch("https://www.googleapis.com/oauth2/v3/certs", {
      cache: "no-store",
      signal: AbortSignal.timeout(8000)
    });
    if (!response.ok) return null;
    type GoogleRsaJwk = {
      kid?: string;
      kty?: string;
      use?: string;
      n?: string;
      e?: string;
    };
    const jwks = await response.json() as { keys?: GoogleRsaJwk[] };
    const jwk = jwks.keys?.find(key => key.kid === header.kid && key.kty === "RSA" && key.use === "sig");
    if (!jwk || typeof jwk.n !== "string" || typeof jwk.e !== "string") return null;
    // Pass only the RSA public-key parameters Node's JWK parser needs. The
    // remote JWKS payload is untrusted JSON and must not be typed as a generic
    // Record<string, unknown> at the crypto API boundary.
    const publicKey = createPublicKey({
      key: { kty: "RSA", n: jwk.n, e: jwk.e },
      format: "jwk"
    });
    const validSignature = verifySignature(
      "RSA-SHA256",
      Buffer.from(`${parts[0]}.${parts[1]}`),
      publicKey,
      Buffer.from(parts[2], "base64url")
    );
    if (!validSignature) return null;
  } catch { return null; }

  const now = Math.floor(Date.now() / 1000);
  const audiences = Array.isArray(claims.aud) ? claims.aud : [claims.aud];
  if (
    !claims.sub || claims.sub.length > 255 ||
    !audiences.includes(clientId) ||
    !["accounts.google.com", "https://accounts.google.com"].includes(claims.iss) ||
    !Number.isFinite(claims.exp) || claims.exp <= now ||
    !Number.isFinite(claims.iat) || claims.iat > now + 60 ||
    typeof claims.email !== "string" ||
    !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(claims.email) ||
    !(claims.email_verified === true || (claims.email_verified as unknown) === "true")
  ) return null;
  return { ...claims, email: claims.email.trim().toLowerCase(), email_verified: true };
}
