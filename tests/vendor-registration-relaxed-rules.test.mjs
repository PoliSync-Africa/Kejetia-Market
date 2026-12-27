import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { resolveGhanaCardCheck, describeGhanaCardManualReview } from "../src/lib/seller-identity-review.mjs";
import { formatGhanaMobileInput, normalizeGhanaMobilePhone } from "../src/lib/ghana-mobile.ts";

const read = (path) => readFileSync(new URL(path, import.meta.url), "utf8");
const wizard = read("../src/app/seller/onboarding/page.tsx");
const signup = read("../src/app/api/auth/signup/route.ts");
const onboard = read("../src/app/api/seller/onboard/route.ts");

test("a Ghana Card the automatic check confirms needs no manual review", () => {
  assert.deepEqual(resolveGhanaCardCheck({ nameMatch: true, dateOfBirthMatch: true }), { accepted: true, automaticMatch: true, manualReviewReason: null });
});

test("a Ghana Card the automatic check cannot confirm is accepted and sent to a person", () => {
  assert.deepEqual(resolveGhanaCardCheck({ nameMatch: false, dateOfBirthMatch: true }), { accepted: true, automaticMatch: false, manualReviewReason: "name_mismatch" });
  assert.deepEqual(resolveGhanaCardCheck({ nameMatch: true, dateOfBirthMatch: false }), { accepted: true, automaticMatch: false, manualReviewReason: "date_of_birth_mismatch" });
  assert.equal(resolveGhanaCardCheck({ errorCode: "GHANA_CARD_AI_UNREADABLE" }).manualReviewReason, "card_unreadable");
  for (const errorCode of ["GHANA_CARD_AI_QUOTA", "GHANA_CARD_AI_UNAVAILABLE", "GHANA_CARD_AI_NOT_CONFIGURED"]) {
    assert.deepEqual(resolveGhanaCardCheck({ errorCode }), { accepted: true, automaticMatch: false, manualReviewReason: "automatic_check_unavailable" });
  }
});

test("only a file that is not a usable picture is refused", () => {
  assert.equal(resolveGhanaCardCheck({ errorCode: "GHANA_CARD_IMAGE_INVALID" }).accepted, false);
});

test("manual review reasons are described for the reviewer and unknown values are ignored", () => {
  assert.match(describeGhanaCardManualReview("name_mismatch"), /name/);
  assert.equal(describeGhanaCardManualReview("constructor"), null);
  assert.equal(describeGhanaCardManualReview(undefined), null);
});

test("a local Ghana number typed with a leading 0 becomes +233", () => {
  assert.equal(formatGhanaMobileInput("0241234567"), "+233241234567");
  assert.equal(formatGhanaMobileInput("024 123 4567"), "+233241234567");
  assert.equal(normalizeGhanaMobilePhone(formatGhanaMobileInput("0241234567")), "+233241234567");
  // Still typing: nothing is rewritten until the number is complete.
  assert.equal(formatGhanaMobileInput("02412"), "02412");
  assert.equal(formatGhanaMobileInput("+233241234567"), "+233241234567");
  assert.equal(formatGhanaMobileInput("233241234567"), "+233241234567");
});

test("Ghana Card verification is not required for personal listings", () => {
  const sell = read("../src/app/sell/page.tsx");
  assert.doesNotMatch(sell, /type=["\x27]file["\x27]|verifyIdentityNow|identityFiles|ghanaCardNumber/i);
  assert.match(sell, /I confirm that I am at least 21 years old/);
});
test("personal listing review can proceed without identity-document verification", () => {
  const sell = read("../src/app/sell/page.tsx");
  const listings = read("../src/app/api/listings/route.ts");
  assert.doesNotMatch(sell, /type=["\x27]file["\x27]|identityFiles|ghanaCardNumber|verifyIdentityNow/i);
  assert.match(listings, /ageConfirmed/);
  assert.match(listings, /status: "pending_review"/);
});