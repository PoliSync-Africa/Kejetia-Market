import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const route = readFileSync(
  new URL("../src/app/api/payments/paystack/initialize/route.ts", import.meta.url),
  "utf8"
);

test("an initialization timeout preserves the Paystack reference for safe recovery", () => {
  const providerCall = route.indexOf('fetch("https://api.paystack.co/transaction/initialize"');
  const catchStart = route.indexOf("} catch {", providerCall);
  const nextResponse = route.indexOf("return NextResponse.json(", catchStart);
  const catchEnd = route.indexOf("\n  }", nextResponse);
  assert.notEqual(providerCall, -1);
  assert.notEqual(catchStart, -1);
  assert.notEqual(nextResponse, -1);
  const timeoutBlock = route.slice(catchStart, catchEnd);

  assert.match(timeoutBlock, /status:\s*502/);
  assert.match(timeoutBlock, /reference has been preserved/i);
  assert.doesNotMatch(timeoutBlock, /\$unset/);
  assert.doesNotMatch(timeoutBlock, /payment\.reference.*undefined/);
});

test("a retry verifies the saved checkout session before resuming or initializing another", () => {
  const existingReferenceBranch = route.indexOf("if (existingReference)");
  const savedSession = route.indexOf("const savedAuthorizationUrl = order.payment?.authorizationUrl", existingReferenceBranch);
  const providerVerification = route.indexOf("transaction/verify/${encodeURIComponent(existingReference)}", savedSession);
  const verifiedResume = route.indexOf("authorizationUrl: savedAuthorizationUrl", providerVerification);
  const claim = route.indexOf('const claim = await db.collection("orders").updateOne(');
  const providerCall = route.indexOf('fetch("https://api.paystack.co/transaction/initialize"');

  assert.notEqual(existingReferenceBranch, -1);
  assert.notEqual(savedSession, -1);
  assert.notEqual(providerVerification, -1);
  assert.notEqual(verifiedResume, -1);
  assert.notEqual(claim, -1);
  assert.notEqual(providerCall, -1);
  assert.ok(existingReferenceBranch < savedSession);
  assert.ok(savedSession < providerVerification);
  assert.ok(providerVerification < verifiedResume);
  assert.ok(verifiedResume < claim, "verified saved sessions must be handled before a new initialization claim");
  assert.ok(claim < providerCall);

  const verificationBlock = route.slice(savedSession, verifiedResume);
  assert.match(verificationBlock, /isPaystackAuthorizationUrl\(savedAuthorizationUrl\)/);
  assert.match(verificationBlock, /sessionMatchesOrder/);
  assert.match(verificationBlock, /sessionVerifiedAmount === sessionExpectedAmount/);
  assert.match(verificationBlock, /currency.*GHS/);
  assert.match(verificationBlock, /sessionStatus === "success"/);
  assert.match(verificationBlock, /reference:\s*existingReference/);
});

test("the authorization URL is persisted before the successful initialization response is returned", () => {
  const save = route.indexOf('const savedCheckout = await db.collection("orders").updateOne(');
  const guard = route.indexOf("if (savedCheckout.modifiedCount !== 1)", save);
  const successResponse = route.indexOf('return NextResponse.json({ provider: "paystack", reference, authorizationUrl: checkoutUrl', guard);

  assert.notEqual(save, -1);
  assert.notEqual(guard, -1);
  assert.notEqual(successResponse, -1);
  assert.ok(save < guard);
  assert.ok(guard < successResponse);
  const saveBlock = route.slice(save, guard);
  assert.match(saveBlock, /"payment\.authorizationUrl":\s*checkoutUrl/);
  assert.match(saveBlock, /"payment\.reference":\s*reference/);
});
