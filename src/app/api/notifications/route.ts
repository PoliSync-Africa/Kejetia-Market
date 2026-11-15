import { NextResponse } from "next/server";
import { ObjectId, type Db } from "mongodb";
import { getCurrentUser } from "@/lib/auth";
import { getDatabase } from "@/lib/mongodb";
import { readJsonObjectLimited } from "@/lib/limited-json";

export const dynamic = "force-dynamic";

let notificationIndexesPromise: Promise<void> | null = null;

async function ensureNotificationIndexes(db: Db) {
  if (!notificationIndexesPromise) {
    notificationIndexesPromise = Promise.all([
      db.collection("notifications").createIndex(
        { recipientId: 1, createdAt: -1 },
        { name: "notifications_recipient_created" }
      ),
      db.collection("notifications").createIndex(
        { recipientId: 1, read: 1, createdAt: -1 },
        { name: "notifications_recipient_read_created" }
      )
    ]).then(() => undefined).catch((error) => {
      notificationIndexesPromise = null;
      throw error;
    });
  }
  await notificationIndexesPromise;
}

export async function GET(request: Request) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "Authentication required." }, { status: 401, headers: { "Cache-Control": "no-store" } });

  const url = new URL(request.url);
  const rawLimit = url.searchParams.get("limit");
  const limit = rawLimit === null ? 20 : Number(rawLimit);
  if (!Number.isInteger(limit) || limit < 1 || limit > 50) {
    return NextResponse.json({ error: "Limit must be an integer between 1 and 50." }, { status: 400, headers: { "Cache-Control": "no-store" } });
  }

  let cursor: { createdAt: string; id: string } | null = null;
  const rawCursor = url.searchParams.get("cursor");
  if (rawCursor) {
    try {
      const decoded: unknown = JSON.parse(Buffer.from(rawCursor, "base64url").toString("utf8"));
      if (!decoded || typeof decoded !== "object" || Array.isArray(decoded)) throw new Error("Invalid cursor");
      const value = decoded as Record<string, unknown>;
      if (typeof value.createdAt !== "string" || !Number.isFinite(Date.parse(value.createdAt)) ||
          typeof value.id !== "string" || !/^[a-fA-F0-9]{24}$/.test(value.id)) throw new Error("Invalid cursor");
      cursor = { createdAt: value.createdAt, id: value.id };
    } catch {
      return NextResponse.json({ error: "Invalid notification cursor." }, { status: 400, headers: { "Cache-Control": "no-store" } });
    }
  }

  const db = await getDatabase();
  await ensureNotificationIndexes(db);
  const recipientFilter = { recipientId: { $in: [user._id, user._id.toString()] } };
  const query: Record<string, unknown> = { ...recipientFilter };
  if (cursor) {
    const createdAt = new Date(cursor.createdAt);
    const id = new ObjectId(cursor.id);
    query.$or = [
      { createdAt: { $lt: createdAt } },
      { createdAt, _id: { $lt: id } }
    ];
  }

  const [notifications, unreadCount] = await Promise.all([
    db.collection("notifications")
      .find(query)
      .sort({ createdAt: -1, _id: -1 })
      .limit(limit + 1)
      .toArray(),
    // Count every unread notification, independently of the paginated display list.
    // $ne: true includes legacy records where the read field is absent.
    db.collection("notifications").countDocuments({
      ...recipientFilter,
      read: { $ne: true },
    }),
  ]);

  const hasMore = notifications.length > limit;
  const items = hasMore ? notifications.slice(0, limit) : notifications;
  const last = items[items.length - 1];
  const nextCursor = hasMore && last?._id && last?.createdAt
    ? Buffer.from(JSON.stringify({ createdAt: new Date(last.createdAt).toISOString(), id: last._id.toString() })).toString("base64url")
    : null;

  return NextResponse.json({ items, unreadCount, nextCursor, hasMore }, { headers: { "Cache-Control": "no-store" } });
}

export async function PATCH(request: Request) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "Authentication required." }, { status: 401, headers: { "Cache-Control": "no-store" } });
  const parsed = await readJsonObjectLimited(request, 16 * 1024);
  if (parsed.kind === "too_large") return NextResponse.json({ error: "Request body is too large." }, { status: 413 });
  if (parsed.kind !== "ok" || !parsed.value || typeof parsed.value !== "object" || Array.isArray(parsed.value)) {
    return NextResponse.json({ error: "Provide notification IDs to mark as read." }, { status: 400 });
  }

  const rawIds = Array.isArray(parsed.value.ids) ? parsed.value.ids : [];
  const ids = [...new Set(rawIds.filter((value: unknown): value is string =>
    typeof value === "string" && /^[a-fA-F0-9]{24}$/.test(value)
  ))];
  if (ids.length < 1 || ids.length > 100 || ids.length !== rawIds.length) {
    return NextResponse.json({ error: "Select between 1 and 100 valid notification IDs." }, { status: 400 });
  }

  const db = await getDatabase();
  await ensureNotificationIndexes(db);
  const result = await db.collection("notifications").updateMany(
    { _id: { $in: ids.map((id) => new ObjectId(id)) }, recipientId: { $in: [user._id, user._id.toString()] }, read: { $ne: true } },
    { $set: { read: true, readAt: new Date() } }
  );
  return NextResponse.json({ ok: true, markedRead: result.modifiedCount }, { headers: { "Cache-Control": "no-store" } });
}
