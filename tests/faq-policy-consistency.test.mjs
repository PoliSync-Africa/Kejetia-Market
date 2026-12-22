import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const read = (path) => readFileSync(new URL(path, import.meta.url), "utf8");

test("FAQ registration guidance covers eligibility, email verification, optional Ghana Card, and company documents", () => {
  const faq = read("../src/app/faq/page.tsx");

  assert.match(faq, /21\+ age requirement/);
  assert.match(faq, /verify your email address/);
  assert.match(faq, /Ghana Card identity verification is optional/);
  assert.match(faq, /Company accounts must still provide the applicable company registration document/);
  assert.match(faq, /Phone OTP verification is not required for ordinary account registration/);
  assert.doesNotMatch(faq, /Vendor registration is automatically approved/);
});

test("FAQ keeps listing moderation, direct marketplace payments, and published subscription terms clear", () => {
  const faq = read("../src/app/faq/page.tsx");

  assert.match(faq, /new listings remain pending moderation/);
  assert.match(faq, /buyers and vendors arrange payment and fulfilment directly/);
  assert.match(faq, /GH₵40/);
  assert.match(faq, /GH₵85/);
  assert.match(faq, /GH₵960/);
  assert.match(faq, /seven-day advance reminder is scheduled/);
  assert.match(faq, /There is no grace period after expiry/);
});

test("FAQ is an independent page and does not reintroduce the Support-page FAQ section", () => {
  const faq = read("../src/app/faq/page.tsx");
  const editorial = read("../src/components/PublicEditorialPage.tsx");
  const aiSupport = read("../src/app/support/ai/page.tsx");

  assert.match(faq, /export default function FrequentlyAskedQuestionsPage/);
  assert.doesNotMatch(faq, /PublicEditorialPage/);
  assert.doesNotMatch(editorial, /faq: \{/);
  assert.doesNotMatch(aiSupport, /support-faq-heading|Frequently asked questions/);
});
