import { NextResponse } from "next/server";
import { ObjectId, type Db, type Filter } from "mongodb";
import { getCurrentUser } from "@/lib/auth";
import { getDatabase } from "@/lib/mongodb";
import { readJsonObjectLimited } from "@/lib/limited-json";

export const dynamic = "force-dynamic";
const PAGE_SIZE = 50;

let notificationIndexesPromise: Promise<void> | null = null;

async function ensureNotificationIndexes(db: Db) {
  if (!notificationIndexesPromise) {
    notificationIndexesPromise = Promise.all([
      db.collection("notifications").createIndex(
        { recipientId: 1, createdAt: -1, _id: -1 },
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

type NotificationCursor = { createdAt: string; id: string };

function decodeCursor(value: string | null): NotificationCursor | null | false {
  if (!value) return null;
  if (value.length > 512) return false;
  try {
    const decoded = JSON.parse(Buffer.from(value, "base64url").toString("utf8")) as Partial<NotificationCursor>;
    if (typeof decoded.createdAt !== "string" || typeof decoded.id !== "string" ||
      !Number.isFinite(Date.parse(decoded.createdAt)) || !/^[a-fA-F0-9]{24}$/.test(decoded.id)) return false;
    return { createdAt: new Date(decoded.createdAt).toISOString(), id: decoded.id };
  } catch {
    return false;
  }
}

export async function GET(request: Request) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "Authentication required." }, { status: 401, headers: { "Cache-Control": "no-store" } });
  const url = new URL(request.url);
  const cursor = decodeCursor(url.searchParams.get("cursor"));
  if (cursor === false) return NextResponse.json({ error: "Invalid notification cursor." }, { status: 400, headers: { "Cache-Control": "no-store" } });

  const db = await getDatabase();
  await ensureNotificationIndexes(db);
  const filter: Filter<Record<string, unknown>> = { recipientId: user._id };
  if (cursor) {
    const createdAt = new Date(cursor.createdAt);
    filter.$or = [
      { createdAt: { $lt: createdAt } },
      { createdAt, _id: { $lt: new ObjectId(cursor.id) } }
    ];
  }
  const [rows, unreadCount] = await Promise.all([
    db.collection("notifications").find(filter).sort({ createdAt: -1, _id: -1 }).limit(PAGE_SIZE + 1).toArray(),
    db.collection("notifications").countDocuments({ recipientId: user._id, read: { $ne: true } })
  ]);
  const hasMore = rows.length > PAGE_SIZE;
  const items = rows.slice(0, PAGE_SIZE);
  const last = items[items.length - 1];
  const nextCursor = hasMore && last ? Buffer.from(JSON.stringify({
    createdAt: new Date(last.createdAt ?? 0).toISOString(),
    id: String(last._id)
  })).toString("base64url") : null;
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
    { _id: { $in: ids.map((id) => new ObjectId(id)) }, recipientId: user._id, read: { $ne: true } },
    { $set: { read: true, readAt: new Date() } }
  );
  return NextResponse.json({ ok: true, markedRead: result.modifiedCount }, { headers: { "Cache-Control": "no-store" } });
}
