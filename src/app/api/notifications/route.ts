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

export async function GET() {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "Authentication required." }, { status: 401 });
  const db = await getDatabase();
  await ensureNotificationIndexes(db);
  const [notifications, unreadCount] = await Promise.all([
    db.collection("notifications")
      .find({ recipientId: user._id })
      .sort({ createdAt: -1 })
      .limit(100)
      .toArray(),
    // Keep the UI list bounded, but count all unread notifications separately.
    // $ne: true includes legacy records where the read field is absent.
    db.collection("notifications").countDocuments({
      recipientId: user._id,
      read: { $ne: true },
    }),
  ]);
  return NextResponse.json({ items: notifications, unreadCount }, { headers: { "Cache-Control": "no-store" } });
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
