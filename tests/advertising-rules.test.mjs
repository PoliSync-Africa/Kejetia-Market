import test from "node:test";
import assert from "node:assert/strict";
import { LIVE_AD_STATUSES, AD_PLACEMENT_RATES, quoteAdCampaign, normalizeAdCta, adCtaHref, manualAdPaymentDecision } from "../src/lib/advertising-rules.mjs";

const start = new Date("2027-01-01T08:00:00Z");
const after = days => new Date(start.getTime() + days * 86400000);

test("approved promotion prices: one week and one month for every listed placement", () => {
  const expected = { sponsored_product: [35, 120], sponsored_search: [50, 180], top_strip: [80, 280], category_feature: [120, 400], homepage_spotlight: [250, 850], festival_takeover: [500, 1600] };
  assert.deepEqual(Object.keys(AD_PLACEMENT_RATES).sort(), Object.keys(expected).sort());
  for (const [placement, [weekly, monthly]] of Object.entries(expected)) {
    assert.equal(quoteAdCampaign(placement, start, after(7)).amount, weekly, placement + " 7 days");
    assert.equal(quoteAdCampaign(placement, start, after(30)).amount, monthly, placement + " 30 days");
  }
});

test("part weeks are charged per started week and never cost more than a month", () => {
  assert.equal(quoteAdCampaign("sponsored_product", start, after(3)).amount, 35);
  assert.equal(quoteAdCampaign("sponsored_product", start, after(14)).amount, 70);
  assert.equal(quoteAdCampaign("sponsored_product", start, after(28)).amount, 120);
  assert.equal(quoteAdCampaign("sponsored_product", start, after(37)).amount, 155);
});

test("placements without a listed price and invalid dates get no automatic price", () => {
  assert.equal(quoteAdCampaign("brand_store", start, after(7)), null);
  assert.equal(quoteAdCampaign("top_strip", after(7), start), null);
});

test("a promotion action is Website, Message, Call or WhatsApp", () => {
  assert.deepEqual(normalizeAdCta({ ctaType: "whatsapp", ctaTarget: "024 123 4567" }), { ok: true, ctaType: "whatsapp", ctaTarget: "+233241234567" });
  assert.deepEqual(normalizeAdCta({ ctaType: "call", ctaTarget: "+233241234567" }), { ok: true, ctaType: "call", ctaTarget: "+233241234567" });
  assert.equal(normalizeAdCta({ ctaType: "call", ctaTarget: "12345" }).ok, false);
  assert.equal(normalizeAdCta({ ctaType: "website", ctaTarget: "javascript:alert(1)" }).ok, false);
  assert.equal(normalizeAdCta({ ctaType: "message", ctaTarget: "not-a-listing" }).ok, false);
  assert.equal(normalizeAdCta({ ctaType: "sms", ctaTarget: "0241234567" }).ok, false);
  // Promotions saved before actions existed keep their website link.
  assert.deepEqual(normalizeAdCta({ destinationUrl: "https://example.com/offer" }), { ok: true, ctaType: "website", ctaTarget: "https://example.com/offer" });
});

test("action links open the dialer, WhatsApp, the in-app conversation or the website", () => {
  assert.equal(adCtaHref({ ctaType: "call", ctaTarget: "+233241234567" }), "tel:+233241234567");
  assert.match(adCtaHref({ name: "Easter sale", ctaType: "whatsapp", ctaTarget: "+233241234567" }), /^https:\/\/wa\.me\/233241234567\?text=.*Easter%20sale/);
  assert.equal(adCtaHref({ ctaType: "message", ctaTarget: "64b7f0c2a1d2e3f4a5b6c7d8" }), "/messages?productId=64b7f0c2a1d2e3f4a5b6c7d8");
  assert.equal(adCtaHref({ ctaType: "website", ctaTarget: "" }), "");
  assert.equal(adCtaHref({ ctaType: "call", ctaTarget: "javascript:alert(1)" }), "");
});

const pending = { status: "approved", billingStatus: "payment_pending", budget: 80, startAt: start, endAt: after(7), payment: { reference: "KMADPS_abc_1", amount: 80 } };
const evidence = { reference: "MoMo 4471220931", note: "Advertiser report shows the MoMo debit SMS for GHS 80." };
const now = new Date("2026-12-28T08:00:00Z");

test("a payment is confirmed by hand only when the advertiser paid and Paystack did not confirm", () => {
  const ok = manualAdPaymentDecision(pending, evidence, now);
  assert.equal(ok.ok, true);
  assert.equal(ok.nextStatus, "scheduled");
  assert.equal(manualAdPaymentDecision(pending, evidence, after(1)).nextStatus, "active");
  for (const billingStatus of ["not_configured", "unpaid", "paid", "admin_comped"]) {
    assert.equal(manualAdPaymentDecision({ ...pending, billingStatus }, evidence, now).ok, false, billingStatus);
  }
  assert.equal(manualAdPaymentDecision({ ...pending, payment: {} }, evidence, now).ok, false);
  assert.equal(manualAdPaymentDecision({ ...pending, status: "pending_review" }, evidence, now).ok, false);
  assert.equal(manualAdPaymentDecision({ ...pending, budget: 120 }, evidence, now).ok, false);
});

test("confirming by hand requires the reviewed evidence and live dates", () => {
  assert.equal(manualAdPaymentDecision(pending, { reference: "", note: evidence.note }, now).ok, false);
  assert.equal(manualAdPaymentDecision(pending, { reference: evidence.reference, note: "paid" }, now).ok, false);
  assert.equal(manualAdPaymentDecision(pending, evidence, after(8)).ok, false);
});

test("a paid promotion shows whether its payment stored it as active, scheduled or approved", () => {
  assert.deepEqual([...LIVE_AD_STATUSES].sort(), ["active", "approved", "scheduled"]);
  for (const hidden of ["pending_review", "rejected", "paused", "ended"]) assert.equal(LIVE_AD_STATUSES.includes(hidden), false, hidden);
});
