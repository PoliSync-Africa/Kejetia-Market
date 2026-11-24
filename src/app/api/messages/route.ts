import { NextResponse } from "next/server";
import { ObjectId, type Db, type Collection } from "mongodb";
import { getCurrentUser } from "@/lib/auth";
import { getDatabase } from "@/lib/mongodb";
import { readJsonObjectLimited } from "@/lib/limited-json";
import { consumeAuthRateLimit } from "@/lib/auth-rate-limits";

export const dynamic = "force-dynamic";
const MAX_MESSAGE_LENGTH = 2000;
const MESSAGE_PAGE_SIZE = 100;
const INBOX_PAGE_SIZE = 50;

type Conversation = {
  _id: ObjectId;
  productId: ObjectId;
  buyerId: ObjectId;
  sellerId: ObjectId;
  participantIds: ObjectId[];
  productName: string;
  createdAt: Date;
  updatedAt: Date;
  lastMessagePreview: string;
  lastMessageAt: Date;
};

type SellerMessage = {
  _id?: ObjectId;
  conversationId: ObjectId;
  productId: ObjectId;
  senderId: ObjectId;
  recipientId: ObjectId;
  text: string;
  createdAt: Date;
  readAt?: Date;
};

let indexesPromise: Promise<void> | null = null;
async function ensureIndexes(db: Db) {
  if (!indexesPromise) {
    indexesPromise = Promise.all([
      db.collection<Conversation>("seller_conversations").createIndex(
        { productId: 1, buyerId: 1, sellerId: 1 },
        { unique: true, name: "seller_conversation_product_buyer_seller" }
      ),
      db.collection<Conversation>("seller_conversations").createIndex(
        { participantIds: 1, updatedAt: -1 },
        { name: "seller_conversation_participants_updated" }
      ),
      db.collection<SellerMessage>("seller_messages").createIndex(
        { conversationId: 1, createdAt: 1, _id: 1 },
        { name: "seller_messages_conversation_created" }
      ),
      db.collection<SellerMessage>("seller_messages").createIndex(
        { recipientId: 1, readAt: 1, createdAt: -1 },
        { name: "seller_messages_recipient_unread" }
      )
    ]).then(() => undefined).catch(error => {
      indexesPromise = null;
      throw error;
    });
  }
  await indexesPromise;
}

function idFrom(value: unknown): ObjectId | null {
  const raw = value instanceof ObjectId ? value.toString() : typeof value === "string" ? value : "";
  return ObjectId.isValid(raw) ? new ObjectId(raw) : null;
}

async function getActiveProduct(db: Db, productId: ObjectId) {
  const product = await db.collection("products").findOne(
    { _id: productId, status: "active" },
    { projection: { _id: 1, name: 1, sellerId: 1 } }
  );
  if (!product) return null;
  const sellerId = idFrom(product.sellerId);
  if (!sellerId) return null;
  const [sellerProfile, sellerUser] = await Promise.all([
    db.collection("seller_profiles").findOne({
      status: "approved",
      $or: [{ userId: sellerId.toString() }, { userId: sellerId }]
    }, { projection: { _id: 1, businessType: 1, vendorSubscription: 1 } }),
    db.collection("users").findOne({ _id: sellerId, role: "seller", sellerStatus: "approved" }, { projection: { _id: 1 } })
  ]);
  if (!sellerProfile || !sellerUser || !["retail", "wholesale", "suppliers", "manufacturers"].includes(String(sellerProfile.businessType || ""))) return null;
  const subscription = sellerProfile.vendorSubscription as { currentPeriodEndAt?: unknown; status?: unknown } | undefined;
  const periodEnd = subscription?.currentPeriodEndAt instanceof Date ? subscription.currentPeriodEndAt : null;
  if (!periodEnd || periodEnd <= new Date() || !["trial", "active"].includes(String(subscription?.status || ""))) return null;
  return { id: product._id as ObjectId, name: String(product.name || "Marketplace product"), sellerId };
}

function toPublicConversation(conversation: Conversation) {
  return {
    id: conversation._id.toString(),
    productId: conversation.productId.toString(),
    productName: conversation.productName,
    buyerId: conversation.buyerId.toString(),
    sellerId: conversation.sellerId.toString()
  };
}

async function loadInboxItems(
  db: Db,
  conversations: Collection<Conversation>,
  messages: Collection<SellerMessage>,
  userId: ObjectId
) {
  const rows = await conversations.find({ participantIds: userId })
    .sort({ updatedAt: -1, _id: -1 })
    .limit(INBOX_PAGE_SIZE)
    .toArray();
  return Promise.all(rows.map(async conversation => {
    const otherId = conversation.buyerId.equals(userId) ? conversation.sellerId : conversation.buyerId;
    const [other, unreadCount] = await Promise.all([
      db.collection("users").findOne({ _id: otherId }, { projection: { firstName: 1, surname: 1, storeName: 1, role: 1 } }),
      messages.countDocuments({ conversationId: conversation._id, recipientId: userId, readAt: { $exists: false } })
    ]);
    const displayName = conversation.buyerId.equals(userId)
      ? String((await db.collection("seller_profiles").findOne({ $or: [{ userId: otherId.toString() }, { userId: otherId }] }, { projection: { storeName: 1 } }))?.storeName || other?.firstName || "Seller")
      : [other?.firstName, other?.surname].filter(Boolean).join(" ") || "Buyer";
    return {
      id: conversation._id.toString(),
      productId: conversation.productId.toString(),
      productName: conversation.productName,
      otherPartyName: displayName,
      lastMessagePreview: conversation.lastMessagePreview,
      updatedAt: conversation.updatedAt,
      unreadCount
    };
  }));
}

async function loadThread(messages: Collection<SellerMessage>, conversationId: ObjectId, userId: ObjectId) {
  // Read only the newest page, then restore chronological display order.
  const newestFirst = await messages.find({ conversationId })
    .sort({ createdAt: -1, _id: -1 })
    .limit(MESSAGE_PAGE_SIZE)
    .toArray();
  const threadMessages = newestFirst.reverse();

  // Mark only messages actually returned to this participant as read.
  const displayedMessageIds = threadMessages
    .filter(message => message.recipientId.equals(userId) && !message.readAt && message._id)
    .map(message => message._id!);
  if (displayedMessageIds.length) {
    await messages.updateMany(
      { _id: { $in: displayedMessageIds }, recipientId: userId, readAt: { $exists: false } },
      { $set: { readAt: new Date() } }
    );
  }
  return threadMessages.map(message => ({
    id: message._id!.toString(),
    senderId: message.senderId.toString(),
    text: message.text,
    createdAt: message.createdAt
  }));
}

export async function GET(request: Request) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "Sign in to view messages." }, { status: 401, headers: { "Cache-Control": "no-store" } });
  const url = new URL(request.url);
  const conversationIdText = url.searchParams.get("conversationId");
  const productIdText = url.searchParams.get("productId");
  if (conversationIdText && !ObjectId.isValid(conversationIdText)) return NextResponse.json({ error: "Conversation not found." }, { status: 404, headers: { "Cache-Control": "no-store" } });
  if (productIdText && !ObjectId.isValid(productIdText)) return NextResponse.json({ error: "Product not found." }, { status: 404, headers: { "Cache-Control": "no-store" } });
  if (conversationIdText && productIdText) return NextResponse.json({ error: "Choose a conversation or a product, not both." }, { status: 400, headers: { "Cache-Control": "no-store" } });

  const db = await getDatabase();
  await ensureIndexes(db);
  const conversations = db.collection<Conversation>("seller_conversations");
  const messages = db.collection<SellerMessage>("seller_messages");

  if (conversationIdText) {
    const conversation = await conversations.findOne({ _id: new ObjectId(conversationIdText), participantIds: user._id });
    if (!conversation) return NextResponse.json({ error: "Conversation not found." }, { status: 404, headers: { "Cache-Control": "no-store" } });
    const threadMessages = await loadThread(messages, conversation._id, user._id);
    // Refresh inbox counts after marking displayed messages as read.
    const items = await loadInboxItems(db, conversations, messages, user._id);
    const unreadCount = await messages.countDocuments({ recipientId: user._id, readAt: { $exists: false } });
    return NextResponse.json({
      conversation: toPublicConversation(conversation),
      messages: threadMessages,
      items,
      unreadCount,
      currentUserId: user._id.toString()
    }, { headers: { "Cache-Control": "no-store" } });
  }

  if (productIdText) {
    const product = await getActiveProduct(db, new ObjectId(productIdText));
    if (!product) return NextResponse.json({ error: "This active listing is unavailable for messaging." }, { status: 404, headers: { "Cache-Control": "no-store" } });
    if (product.sellerId.equals(user._id)) return NextResponse.json({ error: "You cannot message yourself about your own listing." }, { status: 400, headers: { "Cache-Control": "no-store" } });
    const conversation = await conversations.findOne({ productId: product.id, buyerId: user._id, sellerId: product.sellerId });
    if (!conversation) {
      const items = await loadInboxItems(db, conversations, messages, user._id);
      return NextResponse.json({ conversation: null, messages: [], product: { id: product.id.toString(), name: product.name }, items, currentUserId: user._id.toString() }, { headers: { "Cache-Control": "no-store" } });
    }
    const threadMessages = await loadThread(messages, conversation._id, user._id);
    // Refresh inbox counts after marking displayed messages as read.
    const items = await loadInboxItems(db, conversations, messages, user._id);
    const unreadCount = await messages.countDocuments({ recipientId: user._id, readAt: { $exists: false } });
    return NextResponse.json({
      conversation: toPublicConversation(conversation),
      messages: threadMessages,
      product: { id: product.id.toString(), name: product.name },
      items,
      unreadCount,
      currentUserId: user._id.toString()
    }, { headers: { "Cache-Control": "no-store" } });
  }

  const items = await loadInboxItems(db, conversations, messages, user._id);
  const unreadCount = await messages.countDocuments({ recipientId: user._id, readAt: { $exists: false } });
  return NextResponse.json({ items, unreadCount, conversation: null, messages: [], currentUserId: user._id.toString() }, { headers: { "Cache-Control": "no-store" } });
}

export async function POST(request: Request) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "Sign in to message a seller." }, { status: 401, headers: { "Cache-Control": "no-store" } });
  const parsed = await readJsonObjectLimited(request, 8 * 1024);
  if (parsed.kind === "too_large") return NextResponse.json({ error: "Message request is too large." }, { status: 413, headers: { "Cache-Control": "no-store" } });
  if (parsed.kind !== "ok" || !parsed.value || typeof parsed.value !== "object" || Array.isArray(parsed.value)) return NextResponse.json({ error: "Provide a valid message." }, { status: 400, headers: { "Cache-Control": "no-store" } });
  const body = parsed.value as Record<string, unknown>;
  const text = typeof body.text === "string" ? body.text.trim() : "";
  if (!text || text.length > MAX_MESSAGE_LENGTH) return NextResponse.json({ error: "Write a message between 1 and 2,000 characters." }, { status: 400, headers: { "Cache-Control": "no-store" } });
  if (body.conversationId !== undefined && (typeof body.conversationId !== "string" || !ObjectId.isValid(body.conversationId))) {
    return NextResponse.json({ error: "Invalid conversationId." }, { status: 400, headers: { "Cache-Control": "no-store" } });
  }
  if (body.productId !== undefined && (typeof body.productId !== "string" || !ObjectId.isValid(body.productId))) {
    return NextResponse.json({ error: "Invalid productId." }, { status: 400, headers: { "Cache-Control": "no-store" } });
  }
  const conversationId = typeof body.conversationId === "string" ? new ObjectId(body.conversationId) : null;
  const productId = typeof body.productId === "string" ? new ObjectId(body.productId) : null;
  if (!conversationId && !productId) return NextResponse.json({ error: "A valid conversationId or productId is required." }, { status: 400, headers: { "Cache-Control": "no-store" } });
  if (conversationId && productId) return NextResponse.json({ error: "Choose a conversation or a product, not both." }, { status: 400, headers: { "Cache-Control": "no-store" } });

  const db = await getDatabase();
  const allowedToSend = await consumeAuthRateLimit(db, "seller-message:" + user._id.toString(), 30, 15 * 60 * 1000);
  if (!allowedToSend) return NextResponse.json({ error: "You have sent too many messages. Please wait 15 minutes before trying again." }, { status: 429, headers: { "Cache-Control": "no-store", "Retry-After": "900" } });
  await ensureIndexes(db);
  const conversations = db.collection<Conversation>("seller_conversations");
  const messages = db.collection<SellerMessage>("seller_messages");
  let conversation: Conversation | null = null;
  let recipientId: ObjectId | null = null;

  if (conversationId) {
    conversation = await conversations.findOne({ _id: conversationId, participantIds: user._id });
    if (!conversation) return NextResponse.json({ error: "Conversation not found." }, { status: 404, headers: { "Cache-Control": "no-store" } });
    recipientId = conversation.buyerId.equals(user._id) ? conversation.sellerId : conversation.buyerId;
  } else if (productId) {
    const product = await getActiveProduct(db, productId);
    if (!product) return NextResponse.json({ error: "This active listing is unavailable for messaging." }, { status: 404, headers: { "Cache-Control": "no-store" } });
    if (product.sellerId.equals(user._id)) return NextResponse.json({ error: "You cannot message yourself about your own listing." }, { status: 400, headers: { "Cache-Control": "no-store" } });
    const now = new Date();
    const document = {
      productId: product.id,
      buyerId: user._id,
      sellerId: product.sellerId,
      participantIds: [user._id, product.sellerId],
      productName: product.name,
      createdAt: now,
      updatedAt: now,
      lastMessagePreview: "",
      lastMessageAt: now
    };
    try {
      await conversations.updateOne(
        { productId: product.id, buyerId: user._id, sellerId: product.sellerId },
        { $setOnInsert: document },
        { upsert: true }
      );
    } catch (error) {
      const duplicate = typeof error === "object" && error !== null && "code" in error && (error as { code?: unknown }).code === 11000;
      if (!duplicate) throw error;
    }
    conversation = await conversations.findOne({ productId: product.id, buyerId: user._id, sellerId: product.sellerId });
    if (!conversation) return NextResponse.json({ error: "Unable to open this conversation. Please retry." }, { status: 503, headers: { "Cache-Control": "no-store" } });
    recipientId = product.sellerId;
  }

  if (!conversation || !recipientId) return NextResponse.json({ error: "Unable to open this conversation." }, { status: 400, headers: { "Cache-Control": "no-store" } });
  const now = new Date();
  const result = await messages.insertOne({
    conversationId: conversation._id,
    productId: conversation.productId,
    senderId: user._id,
    recipientId,
    text,
    createdAt: now
  });
  await conversations.updateOne({ _id: conversation._id, participantIds: user._id }, {
    $set: { updatedAt: now, lastMessageAt: now, lastMessagePreview: text.slice(0, 160) }
  });
  const messageId = result.insertedId.toString();
  return NextResponse.json({
    ok: true,
    conversation: toPublicConversation(conversation),
    message: { id: messageId, senderId: user._id.toString(), text, createdAt: now }, currentUserId: user._id.toString()
  }, { status: 201, headers: { "Cache-Control": "no-store" } });
}
