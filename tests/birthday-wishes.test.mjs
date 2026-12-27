import test from "node:test";
import assert from "node:assert/strict";
import { birthdayMatchesUtcDate, normalizeBirthdayDate, birthdayWishKey } from "../src/lib/birthday-wishes.mjs";

test("birthday dates are validated as real YYYY-MM-DD calendar dates", () => {
  assert.equal(normalizeBirthdayDate("1994-12-18"), "1994-12-18");
  assert.equal(normalizeBirthdayDate("1994-02-29"), null);
  assert.equal(normalizeBirthdayDate("1994-13-01"), null);
  assert.equal(normalizeBirthdayDate("18-12-1994"), null);
  assert.equal(normalizeBirthdayDate(new Date("1994-12-18T00:00:00.000Z")), null);
});

test("birthday matching uses UTC month/day and ignores birth year", () => {
  assert.equal(birthdayMatchesUtcDate("1994-12-18", new Date("2026-12-18T08:00:00.000Z")), true);
  assert.equal(birthdayMatchesUtcDate("1994-12-17", new Date("2026-12-18T08:00:00.000Z")), false);
  assert.equal(birthdayMatchesUtcDate("1994-12-18", new Date("2026-12-17T23:59:59.000Z")), false);
});

test("29 February birthdays are observed on 1 March in non-leap years", () => {
  assert.equal(birthdayMatchesUtcDate("2000-02-29", new Date("2024-02-29T08:00:00.000Z")), true);
  assert.equal(birthdayMatchesUtcDate("2000-02-29", new Date("2025-03-01T08:00:00.000Z")), true);
  assert.equal(birthdayMatchesUtcDate("2000-02-29", new Date("2025-02-28T08:00:00.000Z")), false);
});

test("birthday wish keys are deterministic per account and calendar year", () => {
  assert.equal(birthdayWishKey("abc123", 2026), "birthday-wish:2026:abc123");
  assert.notEqual(birthdayWishKey("abc123", 2026), birthdayWishKey("abc123", 2027));
});
