import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const read = path => readFileSync(new URL(path, import.meta.url), "utf8");
const route = read("../src/app/api/messages/route.ts");
const homepage = read("../src/app/HomePageClient.tsx");
const messagesLink = read("../src/components/MarketplaceMessagesLink.tsx");
const client = read("../src/components/MessagesClient.tsx");
const page = read("../src/app/messages/page.tsx");
const workspace = read("../src/app/workspace/page.tsx");
const account = read("../src/app/account/page.tsx");
const signup = read("../src/app/signup/page.tsx");
const accountPurge = read("../src/app/api/cron/purge-scheduled-account-deletions/route.ts");

test("buyer-seller messages require authentication and bounded, validated text", () => {
  assert.match(route, /getCurrentUser\(\)/);
  assert.match(route, /readJsonObjectLimited\(request, 8 \* 1024\)/);
  assert.match(route, /MAX_MESSAGE_LENGTH = 2000/);
  assert.match(route, /Invalid conversationId/);
  assert.match(route, /Invalid productId/);
  assert.match(route, /if \(!text \|\| text\.length > MAX_MESSAGE_LENGTH\)/);
  assert.match(route, /consumeAuthRateLimit\(db, "seller-message:"/);
});

test("message access is participant-scoped and cannot target an unavailable or self-owned listing", () => {
  assert.match(route, /participantIds: user\._id/);
  assert.match(route, /status: "active"/);
  assert.match(route, /status: "approved"/);
  assert.match(route, /vendorSubscription/);
  assert.match(route, /periodEnd <= new Date\(\)/);
  assert.match(route, /\["trial", "active"\]/);
  assert.match(route, /You cannot message yourself/);
  assert.match(route, /seller_conversation_product_buyer_seller/);
});

test("conversation loads preserve inbox items and fetch the latest messages in chronological order", () => {
  assert.match(route, /const threadMessages = await loadThread\(messages, conversation\._id, user\._id\);[\s\S]*?const items = await loadInboxItems\(db, conversations, messages, user\._id\)/);
  assert.match(route, /if \(!conversation\) \{[\s\S]*?const items = await loadInboxItems\(db, conversations, messages, user\._id\)/);
  assert.match(route, /\.sort\(\{ createdAt: -1, _id: -1 \}\)[\s\S]*?\.limit\(MESSAGE_PAGE_SIZE\)/);
  assert.match(route, /const threadMessages = newestFirst\.reverse\(\)/);
  assert.match(route, /items,\s*unreadCount,\s*currentUserId/);
  assert.match(route, /displayedMessageIds/);
  assert.match(route, /_id: \{ \$in: displayedMessageIds \}/);
  assert.doesNotMatch(route, /sort\(\{ createdAt: 1, _id: 1 \}\)\.limit\(MESSAGE_PAGE_SIZE\)/);
});

test("messages stay in the inbox and do not create notification-center records", () => {
  assert.doesNotMatch(route, /collection\("notifications"\)\.updateOne/);
  assert.doesNotMatch(route, /type: "seller_message"/);
  assert.match(route, /seller_messages_recipient_unread/);
  assert.match(route, /unreadCount/);
  assert.match(accountPurge, /collection\("seller_messages"\)\.deleteMany/);
  assert.match(accountPurge, /collection\("seller_conversations"\)\.deleteMany/);
  assert.match(route, /recipientId,/);
});

test("header keeps the messages inbox separate from notifications and displays unread counts", () => {
  assert.ok(homepage.includes('className="header-action messages-header-action"'));
  assert.ok(homepage.includes("<MarketplaceMessagesLink"));
  assert.ok(messagesLink.includes('authenticated ? "/messages" : "/account?returnTo=%2Fmessages"'));
  assert.ok(homepage.includes('className="notification-wrap"'));
  assert.ok(homepage.includes('setMessagesUnreadCount(unreadCount)'));
  assert.ok(homepage.includes('className="messages-head-icon"'));
  assert.ok(homepage.includes('notificationsUnreadCount'));
});

test("product details offer in-platform messaging without reviving cart checkout", () => {
  assert.match(homepage, /\/messages\?productId=/);
  assert.match(homepage, /"messageSeller":"Message seller"/);
  assert.match(homepage, /"messageSeller":"Kɔma adetɔnfoɔ nkra"/);
  assert.match(homepage, /"messageSeller":"Envoyer un message"/);
  assert.doesNotMatch(homepage, /async function addToCart|void addToCart\(|\/api\/cart|cartCount/);
  assert.match(page, /MessagesClient/);
  assert.match(workspace, /href: "\/messages"/);
  assert.match(workspace, /title: "Messages"[\s\S]*?href: "\/messages"/);
  assert.ok(account.includes('"/messages"'));
  assert.ok(account.includes('/messages\\?(?:productId|conversationId)='));
  assert.ok(signup.includes('"/messages"'));
  assert.ok(signup.includes('/messages\\?(?:productId|conversationId)='));
  assert.match(client, /fetch\("\/api\/messages"/);
  assert.match(client, /Kejetia does not process these purchases/);
});