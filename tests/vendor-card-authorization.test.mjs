import test from "node:test";
import assert from "node:assert/strict";
import { randomBytes } from "node:crypto";
import {
  encryptVendorCardAuthorization,
  decryptVendorCardAuthorization
} from "../src/lib/vendor-card-authorization.mjs";

const vendorA = "0123456789abcdef01234567";
const vendorB = "abcdef0123456789abcdef01";
const code = "AUTH_abcdefghijklmnopqrstuvwxyz123456";

test("vendor card authorization encrypts and decrypts for its owning account", () => {
  process.env.VENDOR_CARD_AUTH_ENCRYPTION_KEY = randomBytes(32).toString("base64");
  const encrypted = encryptVendorCardAuthorization(code, vendorA);
  assert.notEqual(encrypted, code);
  assert.equal(decryptVendorCardAuthorization(encrypted, vendorA), code);
});

test("vendor card authorization ciphertext is bound to the vendor account", () => {
  process.env.VENDOR_CARD_AUTH_ENCRYPTION_KEY = randomBytes(32).toString("base64");
  const encrypted = encryptVendorCardAuthorization(code, vendorA);
  assert.throws(() => decryptVendorCardAuthorization(encrypted, vendorB));
});

test("tampered card authorization ciphertext is rejected", () => {
  process.env.VENDOR_CARD_AUTH_ENCRYPTION_KEY = randomBytes(32).toString("base64");
  const encrypted = encryptVendorCardAuthorization(code, vendorA);
  const parts = encrypted.split(".");
  parts[3] = Buffer.from("tampered-card-auth").toString("base64url");
  assert.throws(() => decryptVendorCardAuthorization(parts.join("."), vendorA));
});

test("card authorization encryption rejects missing keys and invalid inputs", () => {
  delete process.env.VENDOR_CARD_AUTH_ENCRYPTION_KEY;
  assert.throws(() => encryptVendorCardAuthorization(code, vendorA), /VENDOR_CARD_AUTH_ENCRYPTION_KEY/);
  process.env.VENDOR_CARD_AUTH_ENCRYPTION_KEY = randomBytes(32).toString("base64");
  assert.throws(() => encryptVendorCardAuthorization("short", vendorA));
  assert.throws(() => encryptVendorCardAuthorization(code, "not-an-object-id"));
});
