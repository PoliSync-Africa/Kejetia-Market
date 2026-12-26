import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

test("Vendor Centre enquiries route into the existing secure messaging and direct-deals workflows", async () => {
  const vendorPage = await readFile(new URL("../src/app/seller/page.tsx", import.meta.url), "utf8");
  const messagesPage = await readFile(new URL("../src/app/messages/page.tsx", import.meta.url), "utf8");
  const messagesApi = await readFile(new URL("../src/app/api/messages/route.ts", import.meta.url), "utf8");
  assert.match(vendorPage, /\["enquiries", "Enquiries"\]/);
  assert.match(vendorPage, /href="\/messages"[^>]*>Open messages inbox<\/Link>/);
  assert.match(vendorPage, /href="\/seller\/direct-deals"[^>]*>Manage direct deals<\/Link>/);
  assert.match(messagesPage, /<MessagesClient\s*\/>/);
  assert.match(messagesApi, /getCurrentUser\(\)/);
  assert.match(messagesApi, /Sign in to view messages/);

  const messagesClient = await readFile(new URL("../src/components/MessagesClient.tsx", import.meta.url), "utf8");
  assert.match(messagesClient, /params\.get\("productId"\)/);
  assert.match(messagesClient, /params\.get\("conversationId"\)/);
  assert.match(messagesClient, /const body = conversationId \? \{ conversationId, text \} : \{ productId, text \}/);
  assert.match(messagesClient, /item\.unreadCount/);
  assert.match(messagesClient, /setDraft\(suggestion\.slice\(0, 2000\)\)/);
});
