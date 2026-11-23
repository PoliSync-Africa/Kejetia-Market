import test from "node:test";
import assert from "node:assert/strict";
import { createHmac, randomBytes } from "node:crypto";
import { readFileSync } from "node:fs";

const read = path => readFileSync(new URL(path, import.meta.url), "utf8");
process.env.ACCOUNT_MFA_ENCRYPTION_KEY = randomBytes(32).toString("base64");
const mfa = await import("../src/lib/account-mfa.ts");

function decodeBase32(value) {
  const alphabet = "ABCDEFGHIJKLMNOPQRSTUVWXYZ234567";
  let buffer = 0;
  let bits = 0;
  const output = [];
  for (const character of value) {
    buffer = (buffer << 5) | alphabet.indexOf(character);
    bits += 5;
    if (bits >= 8) {
      output.push((buffer >>> (bits - 8)) & 255);
      bits -= 8;
    }
  }
  return Buffer.from(output);
}

function totpAtCounter(secret, counter) {
  const message = Buffer.alloc(8);
  message.writeBigUInt64BE(BigInt(counter));
  const digest = createHmac("sha1", decodeBase32(secret)).update(message).digest();
  const offset = digest[digest.length - 1] & 0x0f;
  const binary = ((digest[offset] & 0x7f) << 24) |
    ((digest[offset + 1] & 0xff) << 16) |
    ((digest[offset + 2] & 0xff) << 8) |
    (digest[offset + 3] & 0xff);
  return String(binary % 1_000_000).padStart(6, "0");
}

test("account MFA secrets require a dedicated key and are encrypted at rest", () => {
  const configuredKey = process.env.ACCOUNT_MFA_ENCRYPTION_KEY;
  delete process.env.ACCOUNT_MFA_ENCRYPTION_KEY;
  assert.throws(mfa.assertAccountMfaEncryptionConfigured, /ACCOUNT_MFA_ENCRYPTION_KEY/);
  process.env.ACCOUNT_MFA_ENCRYPTION_KEY = configuredKey;
  const secret = mfa.generateAccountMfaSecret();
  const encrypted = mfa.encryptAccountMfaSecret(secret, "account-a");
  assert.notEqual(encrypted, secret);
  assert.equal(mfa.decryptAccountMfaSecret(encrypted, "account-a"), secret);
  assert.throws(() => mfa.decryptAccountMfaSecret(encrypted, "account-b"));
});

test("TOTP counter verification accepts a valid code and rejects malformed codes", () => {
  const secret = mfa.generateAccountMfaSecret();
  const now = Date.now();
  const counter = Math.floor(now / 30_000);
  const code = totpAtCounter(secret, counter);
  assert.equal(mfa.matchingAccountMfaTotpCounter(secret, code, now), counter);
  assert.equal(mfa.matchingAccountMfaTotpCounter(secret, "12345", now), null);
  assert.equal(mfa.matchingAccountMfaTotpCounter(secret, "abcdef", now), null);
});

test("MFA mutations require an exact trusted browser origin", () => {
  const previousNodeEnv = process.env.NODE_ENV;
  const previousAppUrl = process.env.NEXT_PUBLIC_APP_URL;
  const previousRenderUrl = process.env.RENDER_EXTERNAL_URL;
  try {
    process.env.NODE_ENV = "production";
    delete process.env.NEXT_PUBLIC_APP_URL;
    delete process.env.RENDER_EXTERNAL_URL;
    assert.equal(
      mfa.isTrustedAccountMfaOrigin(new Request("https://api.example/api/account/mfa", {
        method: "POST",
        headers: { origin: "https://kejetiaonlinemall.com" }
      })),
      true
    );
    assert.equal(
      mfa.isTrustedAccountMfaOrigin(new Request("https://api.example/api/account/mfa", {
        method: "POST",
        headers: { origin: "https://attacker.kejetiaonlinemall.com" }
      })),
      false
    );
    assert.equal(
      mfa.isTrustedAccountMfaOrigin(new Request("https://api.example/api/account/mfa", {
        method: "POST",
        headers: { origin: "https://kejetiaonlinemall.com/path" }
      })),
      false
    );
    assert.equal(
      mfa.isTrustedAccountMfaOrigin(new Request("https://api.example/api/account/mfa", { method: "POST" })),
      false
    );
  } finally {
    if (previousNodeEnv === undefined) delete process.env.NODE_ENV;
    else process.env.NODE_ENV = previousNodeEnv;
    if (previousAppUrl === undefined) delete process.env.NEXT_PUBLIC_APP_URL;
    else process.env.NEXT_PUBLIC_APP_URL = previousAppUrl;
    if (previousRenderUrl === undefined) delete process.env.RENDER_EXTERNAL_URL;
    else process.env.RENDER_EXTERNAL_URL = previousRenderUrl;
  }
});

test("recovery codes are unique and hashed independent of display separators", () => {
  const codes = mfa.generateAccountMfaRecoveryCodes();
  assert.equal(codes.length, 10);
  assert.equal(new Set(codes).size, 10);
  for (const code of codes) {
    assert.match(code, /^[A-F0-9]{24}$/);
    assert.equal(mfa.hashAccountMfaRecoveryCode(code), mfa.hashAccountMfaRecoveryCode(code.toLowerCase().replace(/(.{6})/g, "$1-").replace(/-$/, "")));
  }
});

test("account MFA enrollment requires password reauthentication and expiring setup state", () => {
  const setup = read("../src/app/api/account/mfa/setup/route.ts");
  assert.match(setup, /verifyPassword\(currentPassword, account\.passwordHash\)/);
  assert.match(setup, /accountMfaSetupExpiresAt/);
  assert.match(setup, /SETUP_TTL_MS/);
  assert.match(setup, /accountMfaSetupAttempts/);
  assert.match(setup, /accountMfaSetupAttempts: \{ \$lt: 5 \}/);
  assert.match(setup, /attemptClaim\.modifiedCount !== 1/);
  assert.match(setup, /generateAccountMfaRecoveryCodes/);
  assert.match(setup, /deleteMany\(\{ userId: user\._id \}, \{ session \}\)/);
});

test("password sign-in requires a second factor and Google sign-in is disabled", () => {
  const signin = read("../src/app/api/auth/signin/route.ts");
  const google = read("../src/app/api/auth/google/callback/route.ts");
  const auth = read("../src/lib/auth.ts");
  assert.match(signin, /if \(user\.accountMfaEnabledAt\)/);
  assert.match(signin, /createAccountMfaChallenge\(db, user\._id, "password"/);
  assert.match(google, /status: 303/);
  assert.match(google, /external-auth-disabled/);
  assert.doesNotMatch(google, /createAccountMfaChallenge|createSession|verifyGoogleIdToken/);
  assert.match(auth, /options\.mfaVerified !== true/);
  assert.match(auth, /user\.accountMfaEnabledAt && !session\.mfaVerifiedAt/);
});

test("account lifecycle recovery waits for successful MFA and preserves restrictions", () => {
  const signin = read("../src/app/api/auth/signin/route.ts");
  const verify = read("../src/app/api/account/mfa/verify/route.ts");
  const mfaChallenge = signin.indexOf("if (user.accountMfaEnabledAt)");
  const lifecycleMutation = signin.indexOf("if (!user.accountMfaEnabledAt && (user.deactivatedAt || cancellableDeletion))");
  assert.ok(mfaChallenge >= 0 && lifecycleMutation > mfaChallenge,
    "MFA-enabled accounts must receive a challenge before any lifecycle mutation");
  const mfaReturn = signin.indexOf("return response;", mfaChallenge);
  assert.ok(mfaReturn >= 0 && lifecycleMutation > mfaReturn,
    "reactivation/deletion cancellation in sign-in must occur only after the MFA challenge early return");
  assert.match(signin, /if \(!user\.accountMfaEnabledAt && \(user\.deactivatedAt \|\| cancellableDeletion\)\)/,
    "the sign-in lifecycle mutation must explicitly exclude MFA-enabled accounts");
  const failedCodeGuard = verify.indexOf("if (!valid)");
  const lifecycleRecovery = verify.indexOf("// Account lifecycle recovery is permitted only after the second factor succeeds.");
  assert.ok(failedCodeGuard >= 0 && lifecycleRecovery > failedCodeGuard,
    "account recovery must run only after the invalid-code branch");
  assert.match(verify, /account\.disabledAt && !cancellableDeletion/);
  assert.match(verify, /account\.accountGovernance\?\.status === "suspended"/);
  assert.match(verify, /deletion_cancelled_by_signin/);
});

test("MFA challenge verification is rate-limited, single-claim, single-use, and replay-protected", () => {
  const route = read("../src/app/api/account/mfa/verify/route.ts");
  const lib = read("../src/lib/account-mfa.ts");
  assert.match(route, /consumeAuthRateLimit/);
  assert.match(route, /accountRateKey/);
  assert.match(route, /challengeRateKey/);
  assert.match(route, /claimToken/);
  assert.match(route, /attempts: \{ \$lt: 5 \}/);
  assert.match(route, /createSession\(latestAccount\._id, \{ mfaVerified: true \}\)/);
  assert.match(lib, /accountMfaLastUsedCounter/);
  assert.match(lib, /accountMfaRecoveryCodeHashes: codeHash/);
});

test("workspace menu and account security page expose real account MFA separately from the local app lock", () => {
  const menu = read("../src/components/GlobalWorkspaceMenu.tsx");
  const page = read("../src/app/settings/mfa/page.tsx");
  const challenge = read("../src/app/account/mfa/page.tsx");
  assert.match(menu, /href="\/settings\/mfa"/);
  assert.match(menu, /Account authenticator MFA/);
  assert.match(page, /Enable authenticator MFA/);
  assert.match(page, /recovery codes now/i);
  assert.match(page, /disable authenticator MFA/i);
  assert.match(challenge, /Verify and sign in/);
  assert.match(challenge, /recovery code/i);
});
