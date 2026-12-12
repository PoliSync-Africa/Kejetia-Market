import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

const startRoute = await readFile(new URL("../src/app/api/integrations/linkedin/start/route.ts", import.meta.url), "utf8");
const callbackRoute = await readFile(new URL("../src/app/api/integrations/linkedin/callback/route.ts", import.meta.url), "utf8");
const tokenHelper = await readFile(new URL("../src/lib/linkedin-integration.ts", import.meta.url), "utf8");

test("LinkedIn OAuth start requires a Super Admin session with recent MFA", () => {
  assert.match(startRoute, /getCurrentSuperAdmin\(\{ requireRecentMfa: true \}\)/);
  assert.match(startRoute, /kejetia_linkedin_oauth_state/);
  assert.match(startRoute, /httpOnly: true/);
  assert.match(startRoute, /sameSite: "lax"/);
  assert.match(startRoute, /maxAge: 600/);
});

test("LinkedIn OAuth callback validates state and requires recent MFA", () => {
  assert.match(callbackRoute, /timingSafeEqual/);
  assert.match(callbackRoute, /getCurrentSuperAdmin\(\{ requireRecentMfa: true \}\)/);
  assert.match(callbackRoute, /cache: "no-store"/);
  assert.match(callbackRoute, /LINKEDIN_CLIENT_SECRET/);
  assert.match(callbackRoute, /LINKEDIN_REDIRECT_URI/);
});

test("LinkedIn access tokens are encrypted with AES-256-GCM and a dedicated key", () => {
  assert.match(tokenHelper, /createCipheriv\("aes-256-gcm"/);
  assert.match(tokenHelper, /createDecipheriv\("aes-256-gcm"/);
  assert.match(tokenHelper, /LINKEDIN_TOKEN_ENCRYPTION_KEY/);
  assert.match(tokenHelper, /setAAD/);
});
