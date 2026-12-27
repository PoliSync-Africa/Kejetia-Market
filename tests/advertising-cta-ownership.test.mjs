import test from "node:test";
import assert from "node:assert/strict";
import { resolveCampaignCta } from "../src/lib/advertising-cta.ts";

const listingId = "64b7f0c2a1d2e3f4a5b6c7d8";
const dbWith = product => ({ collection: name => ({ findOne: async filter => (name === "products" && product && String(filter._id) === listingId && filter.status === "active" ? product : null) }) });

test("an advertiser can point the Message action only at their own live listing", async () => {
  const db = dbWith({ sellerId: "owner-1" });
  assert.equal((await resolveCampaignCta(db, { ctaType: "message", ctaTarget: listingId }, "owner-1")).ok, true);
  assert.equal((await resolveCampaignCta(db, { ctaType: "message", ctaTarget: listingId }, "someone-else")).ok, false);
  assert.equal((await resolveCampaignCta(dbWith(null), { ctaType: "message", ctaTarget: listingId }, "owner-1")).ok, false, "a listing that is not live is refused");
});

test("Super Admin may choose any live listing, and website actions keep the legacy link field", async () => {
  assert.equal((await resolveCampaignCta(dbWith({ sellerId: "owner-1" }), { ctaType: "message", ctaTarget: listingId }, null)).ok, true);
  assert.deepEqual(await resolveCampaignCta(dbWith(null), { ctaType: "website", ctaTarget: "https://example.com/" }, "owner-1"), { ok: true, ctaType: "website", ctaTarget: "https://example.com/", destinationUrl: "https://example.com/" });
  assert.deepEqual(await resolveCampaignCta(dbWith(null), { ctaType: "call", ctaTarget: "0241234567" }, "owner-1"), { ok: true, ctaType: "call", ctaTarget: "+233241234567", destinationUrl: "" });
});
