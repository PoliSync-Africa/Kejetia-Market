import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

test("AI Promotions Assistant is embedded in the advertiser campaign workflow", async () => {
  const page = await readFile(new URL("../src/app/advertise/AdvertiseClient.tsx", import.meta.url), "utf8");
  assert.match(page, /AI Promotions Assistant/);
  assert.match(page, /Generate campaign ideas/);
  assert.match(page, /Improve conversion potential/);
  assert.match(page, /Apply copy to campaign draft/);
  assert.ok(page.includes("/api/advertising/ai-assistant"));
});

test("AI promotions endpoint requires eligible sign-in and rate limits generation", async () => {
  const route = await readFile(new URL("../src/app/api/advertising/ai-assistant/route.ts", import.meta.url), "utf8");
  assert.match(route, /getCurrentUser\(\)/);
  assert.match(route, /canUseAdvertiserSelfService/);
  assert.match(route, /consumeAiRateLimit\(request,\s*"advertising-assistant",\s*12\)/);
  assert.match(route, /GEMINI_API_KEY/);
  assert.match(route, /AbortSignal\.timeout/);
  assert.match(route, /No campaign was submitted/);
});

test("AI promotions suggestions are bounded and do not claim to generate or publish assets", async () => {
  const route = await readFile(new URL("../src/app/api/advertising/ai-assistant/route.ts", import.meta.url), "utf8");
  assert.match(route, /readJsonObjectLimited\(request,\s*8\s*\*\s*1024\)/);
  assert.match(route, /do not claim an image was generated/);
  assert.match(route, /Never recommend fake reviews, dark patterns, forced clicks/);
  assert.match(route, /responseMimeType:\s*"application\/json"/);
  assert.match(route, /safeResult\(decoded\)/);
  assert.match(route, /creativeText:\s*strings\("creativeText",\s*420\)/, "preserve bounded AI copy so the client can warn before applying it");
});
