import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const read = (path) => readFileSync(new URL(path, import.meta.url), "utf8");

test("public FAQ is standalone and keeps current marketplace guidance independent of AI Support", () => {
  const faq = read("../src/app/faq/page.tsx");
  const editorial = read("../src/components/PublicEditorialPage.tsx");
  const aiSupport = read("../src/app/support/ai/page.tsx");

  assert.match(faq, /FrequentlyAskedQuestionsPage/);
  assert.match(faq, /const faqs = \[/);
  assert.doesNotMatch(faq, /Vendor registration is automatically approved/);
  assert.match(faq, /new listings remain pending moderation/);
  assert.match(faq, /Phone OTP verification is not required for ordinary account registration/);
  assert.match(faq, /GH₵40/);
  assert.match(faq, /GH₵85/);
  assert.match(faq, /GH₵960/);
  assert.match(faq, /new URL\("\/faq", siteUrl\)/);
  assert.doesNotMatch(faq, /PublicEditorialPage/);
  assert.doesNotMatch(editorial, /faq: \{/);
  assert.doesNotMatch(aiSupport, /support-faq-heading|Frequently asked questions/);
  assert.match(aiSupport, /Kejetia AI Support/);
});
