import test from "node:test";
import assert from "node:assert/strict";
import {
  isValidStoredCampaignCreative,
  validateCampaignCreativeUrl,
} from "../src/lib/campaign-media.ts";

test("campaign creative validator accepts only advertiser-scoped HTTPS R2 URLs", () => {
  const previous = process.env.R2_PUBLIC_URL;
  process.env.R2_PUBLIC_URL = "https://cdn.example.test/assets";
  try {
    const valid = "https://cdn.example.test/assets/campaigns/advertiser-123/creative.webp";
    assert.equal(validateCampaignCreativeUrl(valid, "advertiser-123"), valid);
    assert.equal(isValidStoredCampaignCreative(valid, "advertiser-123"), true);
    assert.equal(validateCampaignCreativeUrl(valid, "another-advertiser"), null);
    assert.equal(validateCampaignCreativeUrl("https://evil.example.test/assets/campaigns/advertiser-123/creative.webp", "advertiser-123"), null);
    assert.equal(validateCampaignCreativeUrl("http://cdn.example.test/assets/campaigns/advertiser-123/creative.webp", "advertiser-123"), null);
    assert.equal(validateCampaignCreativeUrl("https://cdn.example.test/assets/campaigns/advertiser-123/creative.webp?track=1", "advertiser-123"), null);
    assert.equal(validateCampaignCreativeUrl("not a URL", "advertiser-123"), null);
  } finally {
    if (previous === undefined) delete process.env.R2_PUBLIC_URL;
    else process.env.R2_PUBLIC_URL = previous;
  }
});

test("legacy campaign data URLs remain bounded and limited to supported raster formats", () => {
  const previous = process.env.R2_PUBLIC_URL;
  process.env.R2_PUBLIC_URL = "https://cdn.example.test/assets";
  try {
    assert.equal(isValidStoredCampaignCreative("data:image/png;base64,aGVsbG8=", "advertiser-123"), true);
    assert.equal(isValidStoredCampaignCreative("data:image/svg+xml;base64,PHN2Zz4=", "advertiser-123"), false);
    assert.equal(isValidStoredCampaignCreative("data:image/png;base64,not-base64!", "advertiser-123"), false);
    assert.equal(isValidStoredCampaignCreative("data:image/png;base64," + "A".repeat(5_600_000), "advertiser-123"), false);
  } finally {
    if (previous === undefined) delete process.env.R2_PUBLIC_URL;
    else process.env.R2_PUBLIC_URL = previous;
  }
});
