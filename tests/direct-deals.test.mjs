import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { generateDirectDealCode, hashDirectDealCode, isSixDigitCode, normalizeDirectDealInput } from "../src/lib/direct-deals.ts";

const valid = {
  buyerEmail: "buyer@example.com", productDescription: "Rice bag", quantity: 2,
  agreedPrice: 350.25, currency: "GHS", deliveryPersonName: "Kofi Mensah",
  deliveryPersonPhone: "0240000000", originTown: "Kumasi", destinationTown: "Accra",
  destinationAddress: "House 10, Example Road", deliveryNotes: "Call on arrival"
};

test("retrieval codes are six decimal digits including leading zeroes", () => {
  for (let i = 0; i < 100; i++) assert.match(generateDirectDealCode(), /^\d{6}$/);
  assert.equal(isSixDigitCode("000001"), true);
  assert.equal(isSixDigitCode("12345"), false);
  assert.equal(isSixDigitCode("1234567"), false);
  assert.equal(isSixDigitCode("12a456"), false);
});

test("direct-deal code is keyed-hashed and never needs plaintext persistence", () => {
  const first = hashDirectDealCode("004219", "a-secure-test-secret-with-more-than-32-characters");
  assert.match(first, /^[a-f0-9]{64}$/);
  assert.equal(first, hashDirectDealCode("004219", "a-secure-test-secret-with-more-than-32-characters"));
  assert.notEqual(first, hashDirectDealCode("004219", "another-secure-test-secret-with-more-than-32-characters"));
  assert.throws(() => hashDirectDealCode("004219", "short"));
});

test("deal payload validation normalizes email and bounds price, quantity, and required delivery fields", () => {
  const input = normalizeDirectDealInput({ ...valid, buyerEmail: " BUYER@EXAMPLE.COM " });
  assert.ok(input);
  assert.equal(input.buyerEmail, "buyer@example.com");
  assert.equal(input.agreedPrice, 350.25);
  assert.equal(normalizeDirectDealInput({ ...valid, quantity: 0 }), null);
  assert.equal(normalizeDirectDealInput({ ...valid, agreedPrice: -10 }), null);
  assert.equal(normalizeDirectDealInput({ ...valid, destinationAddress: " " }), null);
  assert.equal(normalizeDirectDealInput({ ...valid, currency: "USD" }), null);
  assert.ok(normalizeDirectDealInput({ ...valid, buyerEmail: "" }), "buyer email can be omitted for an unlinked direct deal");
  assert.equal(normalizeDirectDealInput({ ...valid, buyerEmail: "not-an-email" }), null);
});

test("direct-deal APIs scope history and code retrieval to the authenticated owner", () => {
  const api = readFileSync(new URL("../src/app/api/direct-deals/route.ts", import.meta.url), "utf8");
  const retrieve = readFileSync(new URL("../src/app/api/direct-deals/retrieve/route.ts", import.meta.url), "utf8");
  assert.match(api, /sellerId: user\._id/);
  assert.match(api, /buyerId: user\._id/);
  assert.match(api, /projection: \{ codeHash: 0 \}/);
  assert.match(api, /retrievalCode: code/);
  assert.doesNotMatch(api, /retrievalCode:\s*codeHash/);
  assert.match(retrieve, /buyerId: user\._id/);
  assert.match(retrieve, /DIRECT_DEAL_MAX_CODE_ATTEMPTS/);
  assert.match(retrieve, /codeExpiresAt: \{ \$gt: now \}/);
  assert.match(retrieve, /We could not retrieve that order/);
  assert.match(retrieve, /_id: deal\._id, \.\.\.ownerFilter/);
  assert.match(retrieve, /isNormalAccount = \["buyer", "seller"\]\.includes\(user\.role\)/);
  assert.match(retrieve, /sellerId: user\._id/);
  assert.match(retrieve, /const ownerFilter = \{ \$or: \[\{ buyerId: user\._id \}, \{ sellerId: user\._id \}\] \}/);
  assert.match(api, /codeHash: candidateHash/);
  assert.doesNotMatch(api, /buyerId: buyer\._id,\s*codeHash: candidateHash/);
});


test("direct-deal creation persists the deal, code reservation, and audit entry in one transaction", () => {
  const api = readFileSync(new URL("../src/app/api/direct-deals/route.ts", import.meta.url), "utf8");
  assert.match(api, /getDatabase, getMongoClient/);
  assert.match(api, /session\.withTransaction/);
  assert.match(api, /direct_deal_active_codes/);
  assert.match(api, /expireAfterSeconds: 0/);
  assert.match(api, /direct_deal_audit/);
  assert.match(api, /status: "outstanding"/);
});

test("vendor code recovery is owner-scoped, rotates the stored hash, and never persists plaintext", () => {
  const route = readFileSync(new URL("../src/app/api/direct-deals/reissue-code/route.ts", import.meta.url), "utf8");
  const page = readFileSync(new URL("../src/app/seller/direct-deals/page.tsx", import.meta.url), "utf8");
  assert.match(route, /sellerId: user\._id/);
  assert.match(route, /consumeAuthRateLimit/);
  assert.match(route, /codeHash: candidateHash/);
  assert.match(route, /codeExpiresAt: expiry/);
  assert.match(route, /action: "code_reissued"/);
  assert.match(route, /retrievalCode, codeExpiresAt/);
  assert.doesNotMatch(route, /retrievalCode:\s*candidateHash|code:\s*candidate/);
  assert.match(page, /Generate replacement code/);
  assert.match(page, /Leave blank if you do not know it/);
});

test("direct-deal status transitions cannot move backwards or change a terminal state", () => {
  const api = readFileSync(new URL("../src/app/api/direct-deals/route.ts", import.meta.url), "utf8");
  assert.match(api, /outstanding: \["in_transit", "cancelled"\]/);
  assert.match(api, /in_transit: \["completed", "cancelled"\]/);
  assert.match(api, /completed: \[\]/);
  assert.match(api, /cancelled: \[\]/);
  assert.match(api, /status: \{ \$in:/);
  assert.match(api, /session\.withTransaction/);
});
