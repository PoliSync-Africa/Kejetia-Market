import { NextResponse } from "next/server";
import { ObjectId } from "mongodb";
import { getCurrentSuperAdmin } from "@/lib/super-admin-auth";
import { getDatabase } from "@/lib/mongodb";
import { readJsonObjectLimited } from "@/lib/limited-json";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";
const NO_STORE = { "Cache-Control": "no-store" };
const PAGE_SIZE_DEFAULT = 25;
const PAGE_SIZE_MAX = 100;
const REASON_MIN_LENGTH = 10;
const REASON_MAX_LENGTH = 500;

/**
 * Read-only privileged inspection of existing buyer-vendor message history.
 * This route deliberately does not use the participant inbox loader: that loader
 * marks messages read, while an administrative inspection must not mutate them.
 */
export async function POST(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const admin = await getCurrentSuperAdmin({ requireRecentMfa: true });
  if (!admin) {
    return NextResponse.json(
      { error: "Super Admin access with recent MFA is required." },
      { status: 403, headers: NO_STORE }
    );
  }

  const { id: idText } = await context.params;
  if (!ObjectId.isValid(idText)) {
    return NextResponse.json({ error: "Provide a valid account record ID." }, { status: 400, headers: NO_STORE });
  }

  const parsed = await readJsonObjectLimited(request, 8 * 1024);
  if (parsed.kind === "too_large") {
    return NextResponse.json({ error: "Request body is too large." }, { status: 413, headers: NO_STORE });
  }
  if (parsed.kind !== "ok") {
    return NextResponse.json({ error: "Provide an access reason and pagination options." }, { status: 400, headers: NO_STORE });
  }

  const reason = typeof parsed.value.reason === "string" ? parsed.value.reason.trim().slice(0, REASON_MAX_LENGTH) : "";
  const page = parsed.value.page === undefined ? 1 : Number(parsed.value.page);
  const pageSize = parsed.value.pageSize === undefined ? PAGE_SIZE_DEFAULT : Number(parsed.value.pageSize);
  if (reason.length < REASON_MIN_LENGTH) {
    return NextResponse.json({ error: "Provide a clear access reason of at least 10 characters." }, { status: 400, headers: NO_STORE });
  }
  if (!Number.isSafeInteger(page) || page < 1 || !Number.isSafeInteger(pageSize) || pageSize < 1 || pageSize > PAGE_SIZE_MAX) {
    return NextResponse.json({ error: "Invalid pagination." }, { status: 400, headers: NO_STORE });
  }

  const accountId = new ObjectId(idText);
  const db = await getDatabase();
  const account = await db.collection("users").findOne(
    { _id: accountId },
    { projection: { _id: 1 } }
  );
  if (!account) {
    return NextResponse.json({ error: "Account not found." }, { status: 404, headers: NO_STORE });
  }

  const conversations = await db.collection("seller_conversations")
    .find({
      $or: [
        { participantIds: accountId },
        { buyerId: accountId },
        { sellerId: accountId }
      ]
    }, {
      projection: { _id: 1, productId: 1, productName: 1, buyerId: 1, sellerId: 1, participantIds: 1, createdAt: 1, updatedAt: 1 }
    })
    .sort({ updatedAt: -1, _id: -1 })
    .toArray();

  const conversationIds = conversations
    .filter((conversation) => {
      const participants = Array.isArray(conversation.participantIds) ? conversation.participantIds : [];
      return participants.some((participant) => participant instanceof ObjectId && participant.equals(accountId)) ||
        (conversation.buyerId instanceof ObjectId && conversation.buyerId.equals(accountId)) ||
        (conversation.sellerId instanceof ObjectId && conversation.sellerId.equals(accountId));
    })
    .map((conversation) => conversation._id as ObjectId);

  const messages = conversationIds.length
    ? await db.collection("seller_messages")
      .find({ conversationId: { $in: conversationIds } })
      .sort({ createdAt: -1, _id: -1 })
      .skip((page - 1) * pageSize)
      .limit(pageSize + 1)
      .toArray()
    : [];
  const hasMore = messages.length > pageSize;
  const items = messages.slice(0, pageSize);
  const totalItems = conversationIds.length
    ? await db.collection("seller_messages").countDocuments({ conversationId: { $in: conversationIds } })
    : 0;
  const earliestMessage = conversationIds.length
    ? await db.collection("seller_messages")
      .find({ conversationId: { $in: conversationIds } }, { projection: { createdAt: 1 } })
      .sort({ createdAt: 1, _id: 1 })
      .limit(1)
      .next()
    : null;

  try {
    await db.collection("admin_private_record_access_log").insertOne({
      actorId: admin._id,
      actorType: "super_admin",
      action: "private_record_viewed",
      recordType: "marketplace_messages",
      targetUserId: accountId,
      reason,
      page,
      pageSize,
      resultCount: items.length,
      outcome: "success",
      createdAt: new Date()
    });
  } catch {
    return NextResponse.json(
      { error: "Private-record access logging is unavailable; no message content was returned." },
      { status: 503, headers: NO_STORE }
    );
  }

  return NextResponse.json({
    accountId: idText,
    source: "seller_messages",
    coverage: {
      status: "partial",
      earliestAvailableAt: earliestMessage?.createdAt instanceof Date ? earliestMessage.createdAt.toISOString() : null,
      note: "Shows retained buyer-vendor messages only. It does not include shopping AI conversation history, which is not stored by its API, or conversations removed before retention."
    },
    items: items.map((message) => ({
      id: message._id instanceof ObjectId ? message._id.toString() : "",
      conversationId: message.conversationId instanceof ObjectId ? message.conversationId.toString() : "",
      productId: message.productId instanceof ObjectId ? message.productId.toString() : "",
      senderId: message.senderId instanceof ObjectId ? message.senderId.toString() : "",
      recipientId: message.recipientId instanceof ObjectId ? message.recipientId.toString() : "",
      text: typeof message.text === "string" ? message.text : "",
      createdAt: message.createdAt instanceof Date ? message.createdAt.toISOString() : null
    })),
    pagination: { page, pageSize, totalItems, totalPages: Math.ceil(totalItems / pageSize), hasMore }
  }, { headers: NO_STORE });
}
