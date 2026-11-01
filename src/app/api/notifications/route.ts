import { NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth";
import { getMongoClient } from "@/lib/mongodb";

export const dynamic = "force-dynamic";

export async function GET() {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "Authentication required." }, { status: 401 });
  const db = (await getMongoClient()).db(process.env.MONGODB_DB || "kejetia_market");
  const notifications = await db.collection("notifications")
    .find({ recipientId: user._id })
    .sort({ createdAt: -1 })
    .limit(100)
    .toArray();
  const unreadCount = notifications.filter((notification) => notification.read !== true).length;
  return NextResponse.json({ items: notifications, unreadCount }, { headers: { "Cache-Control": "no-store" } });
}
