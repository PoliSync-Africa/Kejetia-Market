import test from "node:test";
import assert from "node:assert/strict";
import {
  createGhanaCardApplicantDetailsFingerprint,
  isValidIsoCalendarDate,
  normalizeIdentityText
} from "../src/lib/seller-ghana-card-normalization.ts";

test("normalizes names into usable tokens across spaces, punctuation and accents", () => {
  assert.deepEqual(normalizeIdentityText("  José   Osei-Boateng "), ["jose", "osei", "boateng"]);
  assert.deepEqual(normalizeIdentityText("Nana   Ama"), ["nana", "ama"]);
  assert.deepEqual(normalizeIdentityText(""), []);
});

test("accepts only real YYYY-MM-DD calendar dates", () => {
  assert.equal(isValidIsoCalendarDate("1990-01-01"), true);
  assert.equal(isValidIsoCalendarDate("2000-02-29"), true);
  assert.equal(isValidIsoCalendarDate("1900-02-29"), false);
  assert.equal(isValidIsoCalendarDate("2024-13-01"), false);
  assert.equal(isValidIsoCalendarDate("2024-2-01"), false);
  assert.equal(isValidIsoCalendarDate("not-a-date"), false);
});

test("verification fingerprint is stable for normalized equivalent data and changes for a different account or detail", () => {
  const original = createGhanaCardApplicantDetailsFingerprint("user-1", "Ama", "Osei", "1990-01-01");
  assert.equal(
    createGhanaCardApplicantDetailsFingerprint("user-1", "  AMA  ", "OSEI ", "1990-01-01"),
    original
  );
  assert.notEqual(createGhanaCardApplicantDetailsFingerprint("user-2", "Ama", "Osei", "1990-01-01"), original);
  assert.notEqual(createGhanaCardApplicantDetailsFingerprint("user-1", "Akua", "Osei", "1990-01-01"), original);
  assert.notEqual(createGhanaCardApplicantDetailsFingerprint("user-1", "Ama", "Osei", "1990-01-02"), original);
});
