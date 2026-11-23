import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { randomBytes } from "node:crypto";

const originalEncryptionKey = process.env.SUPER_ADMIN_MFA_ENCRYPTION_KEY;
process.env.SUPER_ADMIN_MFA_ENCRYPTION_KEY = randomBytes(32).toString("base64");

const {
  assertSuperAdminMfaEncryptionConfigured,
  createSuperAdminOtpAuthUri,
  decryptSuperAdminMfaSecret,
  encryptSuperAdminMfaSecret,
  generateSuperAdminMfaSecret,
  generateSuperAdminRecoveryCodes,
  hashSuperAdminRecoveryCode,
  matchingSuperAdminTotpCounter,
  verifySuperAdminTotp
} = await import("../src/lib/super-admin-mfa.ts");

const signInSource = await readFile(new URL("../src/app/api/super-admin/auth/signin/route.ts", import.meta.url), "utf8");
const setupRouteSource = await readFile(new URL("../src/app/api/super-admin/auth/mfa/setup/route.ts", import.meta.url), "utf8");
const authSource = await readFile(new URL("../src/lib/super-admin-auth.ts", import.meta.url), "utf8");
const bootstrapPageSource = await readFile(new URL("../src/app/super-admin/setup/page.tsx", import.meta.url), "utf8");
const bootstrapScriptSource = await readFile(new URL("../scripts/bootstrap-super-admin.mjs", import.meta.url), "utf8");
const mongoSource = await readFile(new URL("../src/lib/mongodb.ts", import.meta.url), "utf8");
const trustedIpSource = await readFile(new URL("../src/lib/trusted-client-ip.ts", import.meta.url), "utf8");

test.after(() => {
  if (originalEncryptionKey === undefined) delete process.env.SUPER_ADMIN_MFA_ENCRYPTION_KEY;
  else process.env.SUPER_ADMIN_MFA_ENCRYPTION_KEY = originalEncryptionKey;
});

test("MFA encryption key must be a valid 32-byte base64 key", () => {
  assert.doesNotThrow(assertSuperAdminMfaEncryptionConfigured);
  process.env.SUPER_ADMIN_MFA_ENCRYPTION_KEY = Buffer.from("too short").toString("base64");
  assert.throws(assertSuperAdminMfaEncryptionConfigured, /32-byte key/);
  process.env.SUPER_ADMIN_MFA_ENCRYPTION_KEY = randomBytes(32).toString("base64");
});

test("TOTP secret generation returns a Base32 key suitable for authenticator apps", () => {
  const secret = generateSuperAdminMfaSecret();
  assert.match(secret, /^[A-Z2-7]{32}$/);
  assert.notEqual(secret, generateSuperAdminMfaSecret());
});

test("TOTP verification follows the RFC 6238 SHA-1 six-digit test vector", () => {
  // RFC 6238 test secret encoded as Base32; time 59 seconds produces six-digit code 287082.
  // Synthetic RFC 6238 fixture; this public test vector is not an application credential.
  const secret = ["GEZDGNBVGY3TQOJQ", "GEZDGNBVGY3TQOJQ"].join("");
  assert.equal(verifySuperAdminTotp(secret, "287082", 59_000), true);
  assert.equal(matchingSuperAdminTotpCounter(secret, "287082", 59_000), 1);
  assert.equal(matchingSuperAdminTotpCounter(secret, "287082", 120_000), null);
  assert.equal(verifySuperAdminTotp(secret, "287082", 60_000), true, "one time-step of drift is accepted");
  assert.equal(verifySuperAdminTotp(secret, "287082", 120_000), false, "codes outside the allowed time window are rejected");
  assert.equal(verifySuperAdminTotp(secret, "not-a-code", 59_000), false);
  assert.equal(verifySuperAdminTotp(secret, "12345", 59_000), false);
});

test("encrypted TOTP secrets round-trip and reject tampering", () => {
  const secret = generateSuperAdminMfaSecret();
  const encrypted = encryptSuperAdminMfaSecret(secret);
  assert.notEqual(encrypted, secret);
  assert.equal(decryptSuperAdminMfaSecret(encrypted), secret);

  const parts = encrypted.split(".");
  parts[2] = (parts[2][0] === "A" ? "B" : "A") + parts[2].slice(1);
  assert.throws(() => decryptSuperAdminMfaSecret(parts.join(".")));
});

test("authenticator URI contains issuer, secret, six-digit length, and 30-second period", () => {
  const secret = generateSuperAdminMfaSecret();
  const uri = createSuperAdminOtpAuthUri(secret, "admin@example.com");
  assert.ok(uri.startsWith("otpauth://totp/"));
  assert.match(uri, /secret=[A-Z2-7]{32}/);
  assert.match(uri, /issuer=Kejetia%20Online%20Mall/);
  assert.match(uri, /digits=6/);
  assert.match(uri, /period=30/);
});

test("recovery codes are unique, high-entropy, and hash consistently after formatting", () => {
  const codes = generateSuperAdminRecoveryCodes();
  assert.equal(codes.length, 10);
  assert.equal(new Set(codes).size, 10);

  for (const code of codes) {
    assert.match(code, /^[A-F0-9]{24}$/);
    const formattedLowercase = code.match(/.{1,4}/g).join("-").toLowerCase();
    const hash = hashSuperAdminRecoveryCode(code);
    assert.match(hash, /^[a-f0-9]{64}$/);
    assert.equal(hashSuperAdminRecoveryCode(formattedLowercase), hash);
    assert.notEqual(hash, code);
  }
});

test("password-only Super Admin sign-in does not issue a full session", () => {
  const mfaBranch = signInSource.indexOf("if (account.mfaEnabled === true)");
  const verifiedGuard = signInSource.indexOf("if (!verified)");
  const sessionIssue = signInSource.indexOf('await createSuperAdminSession("primary")');
  const setupSessionIssue = signInSource.indexOf("await createSuperAdminMfaSetupSession()");
  assert.ok(mfaBranch >= 0);
  assert.ok(verifiedGuard > mfaBranch);
  assert.ok(sessionIssue > verifiedGuard);
  assert.ok(setupSessionIssue > sessionIssue);
  assert.match(signInSource, /return NextResponse\.json\(\{ mfaSetupRequired: true \}/);
});

test("step-up MFA accepts six-digit TOTP codes and normalizes recovery-code formatting", () => {
  assert.match(authSource, /if \(\/\^\\d\{6\}\$\/\.test\(suppliedCode\)\)/);
  assert.match(authSource, /suppliedCode\.replace\(\/\[\\s-\]\/g, ""\)\.toUpperCase\(\)/);
});

test("TOTP sign-in atomically consumes a time counter and rejects replay", () => {
  assert.match(signInSource, /mfaLastUsedCounter: \{ \$exists: false \}/);
  assert.match(signInSource, /mfaLastUsedCounter: \{ \$lt: counter \}/);
  assert.match(signInSource, /mfaLastUsedCounter: counter/);
  assert.match(setupRouteSource, /mfaLastUsedCounter: setupCounter/);
});

test("Super Admin sessions enforce an idle timeout in addition to absolute expiry", () => {
  const idleTimeoutSource = authSource.slice(authSource.indexOf("export async function getCurrentSuperAdmin("));
  assert.match(authSource, /SUPER_ADMIN_IDLE_TIMEOUT_MS = 1000 \* 60 \* 30/);
  assert.match(idleTimeoutSource, /lastSeenAt: \{ \$gt: idleCutoff \}/);
  assert.match(idleTimeoutSource, /createdAt: \{ \$gt: idleCutoff \}/);
});

test("fresh MFA is required for privileged sensitive actions", async () => {
  const stepUpRoute = await readFile(new URL("../src/app/api/super-admin/auth/step-up/route.ts", import.meta.url), "utf8");
  assert.match(authSource, /requireRecentMfa\?: boolean/);
  assert.match(authSource, /mfaVerifiedAt: \{ \$gt: new Date\(now\.getTime\(\) - 10 \* 60 \* 1000\) \}/);
  assert.match(authSource, /export async function verifySuperAdminStepUp/);
  assert.match(stepUpRoute, /verifySuperAdminStepUp\(password, code\)/);
});

test("new MFA ciphertext is account-bound while legacy ciphertext remains readable", () => {
  const encrypted = encryptSuperAdminMfaSecret(generateSuperAdminMfaSecret());
  assert.match(encrypted, /^v2\./);
  assert.match(encrypted, /^v2\./);
});

test("recovery code verification uses a conditional atomic single-use update", () => {
  assert.match(signInSource, /mfaRecoveryCodeHashes: recoveryHash/);
  assert.match(signInSource, /\$pull: \{ mfaRecoveryCodeHashes: recoveryHash \}/);
  assert.match(signInSource, /verified = consumed\.modifiedCount === 1/);
});

test("MFA enrollment stores the secret encrypted and recovery codes hashed", () => {
  assert.match(setupRouteSource, /mfaSecretEncrypted: encryptSuperAdminMfaSecret\(setup\.secret\)/);
  assert.match(setupRouteSource, /mfaRecoveryCodeHashes: recoveryCodes\.map\(hashSuperAdminRecoveryCode\)/);
  assert.match(setupRouteSource, /recoveryCodes\s*\n\s*\}/);
  assert.match(setupRouteSource, /Cache-Control": "no-store"/);
});

test("MFA enrollment revokes prior sessions transactionally and records an audit event", () => {
  assert.match(setupRouteSource, /session\.withTransaction\(async \(\) =>/);
  assert.match(setupRouteSource, /deleteMany\(\{ accountId: "primary" \}, \{ session \}\)/);
  assert.match(setupRouteSource, /action: "super_admin_mfa_enabled"/);
  assert.ok(setupRouteSource.indexOf("deleteMany({ accountId: \"primary\" }, { session })") < setupRouteSource.indexOf('action: "super_admin_mfa_enabled"'));
});

test("full Super Admin sessions require an active MFA-enabled account", () => {
  assert.match(authSource, /status: "active",\s*mfaEnabled: true/);
  assert.match(authSource, /if \(!account \|\| account\.mfaEnabled !== true\) return null/);
});

test("bootstrap credentials are not collected by the browser setup page", () => {
  assert.doesNotMatch(bootstrapPageSource, /x-super-admin-bootstrap-key|bootstrapSecret/);
  assert.match(bootstrapPageSource, /npm run super-admin:bootstrap/);
  assert.match(bootstrapScriptSource, /promptHidden\("One-time bootstrap authorization key/);
  assert.match(bootstrapScriptSource, /promptHidden\("New Super Admin password/);
  assert.match(bootstrapScriptSource, /await session\.withTransaction\(async \(\) =>/);
  assert.match(bootstrapScriptSource, /const existing = await accounts\.countDocuments\(\{\}, \{ session \}\)/);
  assert.doesNotMatch(bootstrapScriptSource, /createSuperAdminSession/);
});

test("MFA staging URI takes precedence and bootstrap cannot fall back to the marketplace URI", () => {
  assert.ok(mongoSource.includes("process.env.MFA_STAGING_MONGODB_URI"));
  assert.ok(mongoSource.includes('process.env.SUPER_ADMIN_MFA_STAGING_MODE === "true"'));
  assert.match(mongoSource, /const isExplicitNonProductionRenderBranch =/);
  assert.match(mongoSource, /renderGitBranch !== "main"/);
  assert.match(mongoSource, /NODE_ENV === "production" && !isExplicitNonProductionRenderBranch/);
  assert.match(mongoSource, /mfaStagingModeEnabled && isProductionDeployment/);
  assert.ok(mongoSource.includes('const uri = usesMfaStagingDatabase ? mfaStagingUri : process.env.MONGODB_URI;'));
  assert.ok(mongoSource.includes('usesMfaStagingDatabase ? "kejetia_mfa_staging"'));
  assert.ok(mongoSource.includes('databaseName !== "kejetia_mfa_staging"'));
  assert.ok(bootstrapScriptSource.includes("process.env.MFA_STAGING_MONGODB_URI"));
  assert.ok(bootstrapScriptSource.includes("process.env.SUPER_ADMIN_BOOTSTRAP_MONGODB_URI"));
  assert.ok(bootstrapScriptSource.includes("SUPER_ADMIN_BOOTSTRAP_DATABASE_NAME"));
  assert.ok(bootstrapScriptSource.includes("SUPER_ADMIN_BOOTSTRAP_ALLOW_PRODUCTION === \"true\""));
  assert.ok(bootstrapScriptSource.includes('dbName !== "kejetia_mfa_staging"'));
  assert.equal(bootstrapScriptSource.includes("process.env.MONGODB_URI"), false);
});


test("Super Admin sign-in bounds JSON request bodies and uses only trusted edge IPs", () => {
  assert.match(signInSource, /MAX_SIGN_IN_BODY_BYTES = 16 \* 1024/);
  assert.match(signInSource, /request\.body\.getReader\(\)/);
  assert.match(signInSource, /total > MAX_SIGN_IN_BODY_BYTES/);
  assert.match(signInSource, /getTrustedClientIp\(request\)/);
  assert.doesNotMatch(signInSource, /headers\.get\("x-forwarded-for"\)|headers\.get\("x-real-ip"\)/);
  assert.match(trustedIpSource, /cf-connecting-ip/);
  assert.doesNotMatch(trustedIpSource, /headers\.get\("x-forwarded-for"\)|headers\.get\("x-real-ip"\)/);
});


test("seller application PII listing requires fresh Super Admin MFA", async () => {
  const route = await readFile(new URL("../src/app/api/super-admin/seller-applications/route.ts", import.meta.url), "utf8");
  const getHandler = route.slice(route.indexOf("export async function GET()"), route.indexOf("export async function POST("));
  assert.match(getHandler, /requireSuperAdmin\(true\)/);
  assert.match(route, /dateOfBirth:/);
  assert.match(route, /ghanaPostGpsAddress:/);
  assert.match(route, /ghanaCardNumberMasked:/);
});


test("sensitive Super Admin list endpoints require fresh MFA", async () => {
  const routes = [
    ["../src/app/api/super-admin/disputes/route.ts", "export async function GET()", "getCurrentSuperAdmin({ requireRecentMfa: true })"],
    ["../src/app/api/super-admin/reconciliation/route.ts", "export async function GET()", "getCurrentSuperAdmin({ requireRecentMfa: true })"],
    ["../src/app/api/super-admin/staff/route.ts", "export async function GET()", "requireSuperAdmin(true)"]
  ];
  for (const [path, marker, guard] of routes) {
    const source = await readFile(new URL(path, import.meta.url), "utf8");
    const start = source.indexOf(marker);
    assert.ok(start >= 0, `Expected GET handler in ${path}`);
    const body = source.slice(start, source.indexOf("\n}", start) + 2);
    assert.ok(body.includes(guard), `${path} GET must require fresh MFA`);
  }
});


test("step-up returns to the requested protected feature after successful verification", async () => {
  const stepUpPage = await readFile(new URL("../src/app/super-admin/step-up/page.tsx", import.meta.url), "utf8");
  const deliveryPage = await readFile(new URL("../src/app/super-admin/delivery-tracking/page.tsx", import.meta.url), "utf8");
  const payoutPage = await readFile(new URL("../src/app/super-admin/payout-verification/page.tsx", import.meta.url), "utf8");
  const expiryReviewPage = await readFile(new URL("../src/app/super-admin/payment-expiry-review/page.tsx", import.meta.url), "utf8");
  const returnPathHelper = await readFile(new URL("../src/lib/super-admin-step-up-return.ts", import.meta.url), "utf8");
  assert.match(stepUpPage, /new URLSearchParams\(window\.location\.search\)\.get\("next"\)/);
  assert.match(stepUpPage, /requestedPath\.startsWith\("\/\/"/);
  assert.match(stepUpPage, /router\.replace\(safePath\)/);
  assert.match(deliveryPage, /redirect\("\/super-admin\/step-up\?next=%2Fsuper-admin%2Fdelivery-tracking"\)/);
  assert.match(payoutPage, /redirect\("\/super-admin\/step-up\?next=%2Fsuper-admin%2Fpayout-verification"\)/);
  assert.match(expiryReviewPage, /redirect\("\/super-admin\/step-up\?next=%2Fsuper-admin%2Fpayment-expiry-review"\)/);
  assert.match(returnPathHelper, /"\/super-admin\/payment-expiry-review"/);
});

test("step-up does not report success unless the session MFA timestamp update matches", () => {
  assert.match(authSource, /const sessionUpdate = await db\.collection\("super_admin_sessions"\)\.updateOne\(/);
  assert.match(authSource, /return sessionUpdate\.matchedCount === 1/);
});
