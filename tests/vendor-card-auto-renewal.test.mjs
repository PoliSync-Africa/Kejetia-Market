import test from "node:test";
import assert from "node:assert/strict";
import { randomBytes } from "node:crypto";
import { storePendingVendorCardAuthorization } from "../src/lib/vendor-card-auto-renewal.mjs";

const userId = "0123456789abcdef01234567";
function fakeDb() {
  const state = new Map();
  return {
    state,
    collection(name) {
      return { async updateOne(filter, update, options) {
        state.set(name + ":" + String(filter._id), { ...update.$set, ...(state.get(name + ":" + String(filter._id)) || {}), ...(options?.upsert ? { upsert: true } : {}) });
      } };
    }
  };
}
const payment = { reference: "vendor-sub-0123456789abcdef01234567-a1", autoRenewConsent: true, autoRenewConsentAt: new Date("2026-12-18T00:00:00Z"), autoRenewConsentVersion: "vendor-card-auto-renewal-v1" };
const authorization = { authorization_code: "AUTH_abcdefghijklmnopqrstuvwxyz123456", reusable: true, channel: "card", last4: "4242", exp_month: "08", exp_year: "2030" };

test("stores consented reusable card authorization encrypted and pending activation", async () => {
  process.env.VENDOR_CARD_AUTH_ENCRYPTION_KEY = randomBytes(32).toString("base64");
  const db = fakeDb();
  const result = await storePendingVendorCardAuthorization({ db, userId, payment, authorization });
  assert.equal(result.status, "pending_activation");
  const stored = db.state.get("vendor_card_authorizations:" + userId);
  assert.notEqual(stored.encryptedAuthorization, authorization.authorization_code);
  assert.equal(stored.status, "pending_activation");
  assert.equal(stored.lastFour, "4242");
  assert.equal(stored.expiryYear, 2030);
});

test("does not store authorization without explicit recorded consent", async () => {
  const db = fakeDb();
  const result = await storePendingVendorCardAuthorization({ db, userId, payment: { reference: payment.reference }, authorization });
  assert.equal(result.stored, false);
  assert.equal(db.state.size, 0);
});

test("does not store reusable authorization for non-card channel or non-reusable authorization", async () => {
  const db = fakeDb();
  assert.equal((await storePendingVendorCardAuthorization({ db, userId, payment, authorization: { ...authorization, channel: "mobile_money" } })).stored, false);
  assert.equal((await storePendingVendorCardAuthorization({ db, userId, payment, authorization: { ...authorization, reusable: false } })).stored, false);
  assert.equal(db.state.size, 0);
});
