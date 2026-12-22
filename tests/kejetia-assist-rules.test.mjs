import test from "node:test";
import assert from "node:assert/strict";
import {
  ANNOUNCEMENT_FIT_CHARS, acceptAnnouncementRewrite, boostEligibility, businessEventRecord, fitAnnouncementText,
  isBoostCampaign, normalizeTextAnimation, planBoost, sanitizeListingDraft, sponsoredSlotPositions, validateComplaintEvidenceKeys
} from "../src/lib/kejetia-assist-rules.mjs";

const seller = "a".repeat(24);
const now = new Date("2026-12-20T10:00:00.000Z");

test("announcement text that already fits is kept, only tidied", () => {
  assert.deepEqual(fitAnnouncementText("  Weekend   sale in Kumasi "), { text: "Weekend sale in Kumasi", shortened: false });
});

test("long announcement text is cut at a whole word to fit the bar", () => {
  const result = fitAnnouncementText("Fresh tomatoes, onions and peppers delivered across Accra and Kumasi every single morning");
  assert.equal(result.shortened, true);
  assert.ok(result.text.length <= ANNOUNCEMENT_FIT_CHARS);
  assert.ok(result.text.endsWith("…"));
  assert.ok(!/\s…$/.test(result.text));
});

test("an assistant rewrite is used only when it fits; otherwise the text is shortened", () => {
  assert.deepEqual(acceptAnnouncementRewrite("x".repeat(90), "\"Fresh tomatoes daily in Accra\""), { text: "Fresh tomatoes daily in Accra", source: "assistant" });
  const tooLong = acceptAnnouncementRewrite("word ".repeat(30), "y".repeat(120));
  assert.equal(tooLong.source, "shortened");
  assert.ok(tooLong.text.length <= ANNOUNCEMENT_FIT_CHARS);
});

test("only the listed text animations are accepted", () => {
  assert.equal(normalizeTextAnimation("highlight"), "highlight");
  assert.equal(normalizeTextAnimation("blink"), "none");
  assert.equal(normalizeTextAnimation(undefined), "none");
});

test("a listing draft keeps a listed category and drops an unknown one", () => {
  const good = sanitizeListingDraft({ name: " Samsung A54  128GB ", description: "Clean phone with box and charger. Battery lasts all day.", category: "phones & tablets" });
  assert.deepEqual(good, { ok: true, value: { name: "Samsung A54 128GB", description: "Clean phone with box and charger. Battery lasts all day.", category: "Phones & tablets" } });
  const unknown = sanitizeListingDraft({ name: "Kente", description: "Six yards of hand woven kente cloth.", category: "Textiles" });
  assert.equal(unknown.ok && unknown.value.category, "");
  assert.equal(sanitizeListingDraft({ name: "", description: "short" }).ok, false);
});

test("a boost costs GHS 35 for 7 days and GHS 120 for 30 days, starting a day later", () => {
  const week = planBoost(7, now);
  assert.equal(week.ok && week.amount, 35);
  assert.equal(week.ok && week.startAt.toISOString(), "2026-12-21T10:00:00.000Z");
  assert.equal(week.ok && week.endAt.toISOString(), "2026-12-28T10:00:00.000Z");
  const month = planBoost(30, now);
  assert.equal(month.ok && month.amount, 120);
  assert.equal(planBoost(14, now).ok, false);
});

test("only the vendor's own live listing with stock and a photo can be boosted", () => {
  const listing = { sellerId: seller, status: "active", stock: 3, image: "https://cdn.example/p.webp" };
  assert.deepEqual(boostEligibility(listing, seller), { ok: true, image: "https://cdn.example/p.webp" });
  assert.equal(boostEligibility(listing, "b".repeat(24)).ok, false);
  assert.equal(boostEligibility({ ...listing, status: "paused" }, seller).ok, false);
  assert.equal(boostEligibility({ ...listing, stock: 0 }, seller).ok, false);
  assert.equal(boostEligibility({ ...listing, image: "", images: [] }, seller).ok, false);
});

test("a boost promotion is recognised by its listing", () => {
  assert.equal(isBoostCampaign({ placement: "sponsored_product", boostProductId: "c".repeat(24) }), true);
  assert.equal(isBoostCampaign({ placement: "sponsored_product" }), false);
  assert.equal(isBoostCampaign({ placement: "top_strip", boostProductId: "c".repeat(24) }), false);
});

test("sponsored listings sit after the fourth card, then every twelve, never past the end", () => {
  assert.deepEqual(sponsoredSlotPositions(40, 3), [4, 16, 28]);
  assert.deepEqual(sponsoredSlotPositions(10, 3), [4]);
  assert.deepEqual(sponsoredSlotPositions(3, 2), []);
  assert.deepEqual(sponsoredSlotPositions(40, 0), []);
});

test("complaint evidence must be the reporter's own uploads, three at most", () => {
  const key = (n) => `complaint-evidence/${seller}/0000000${n}-0000-4000-8000-000000000000.webp`;
  assert.deepEqual(validateComplaintEvidenceKeys([key(1), key(1), key(2)], seller), { ok: true, keys: [key(1), key(2)] });
  assert.deepEqual(validateComplaintEvidenceKeys(undefined, seller), { ok: true, keys: [] });
  assert.equal(validateComplaintEvidenceKeys([key(1), key(2), key(3), key(4)], seller).ok, false);
  assert.equal(validateComplaintEvidenceKeys([`complaint-evidence/${"b".repeat(24)}/00000001-0000-4000-8000-000000000000.webp`], seller).ok, false);
  assert.equal(validateComplaintEvidenceKeys([`complaint-evidence/${seller}/../x.webp`], seller).ok, false);
});

test("business events keep counts and codes only, never free text", () => {
  const record = businessEventRecord("promotion_submission", { placement: "sponsored_product", source: "boost", amount: 35, assisted: true, campaignId: "D".repeat(24), note: "call 0241234567", category: "Not A Code" }, now);
  assert.deepEqual(record, { event: "promotion_submission", createdAt: now, placement: "sponsored_product", source: "boost", amount: 35, assisted: true, campaignId: "d".repeat(24) });
  assert.equal(businessEventRecord("page_view", {}), null);
});
