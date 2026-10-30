import { NextResponse } from "next/server";
import { ObjectId } from "mongodb";
import { getCurrentUser } from "@/lib/auth";
import { getDatabase } from "@/lib/mongodb";

export const dynamic = "force-dynamic";
const NO_STORE = { "Cache-Control": "no-store" };

export async function GET() {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "Sign in to view notifications." }, { status: 401, headers: NO_STORE });
  const db = await getDatabase();
  const notifications = await db.collection("customer_notifications")
    .find({ buyerId: user._id })
    .sort({ createdAt: -1 })
    .limit(30)
    .project({ buyerId: 0 })
    .toArray();
  return NextResponse.json({
    items: notifications.map((item) => ({
      ...item,
      _id: String(item._id),
      orderId: String(item.orderId),
      createdAt: item.createdAt instanceof Date ? item.createdAt.toISOString() : item.createdAt,
      estimatedReadyWindow: item.estimatedReadyWindow ? {
        startAt: item.estimatedReadyWindow.startAt instanceof Date ? item.estimatedReadyWindow.startAt.toISOString() : item.estimatedReadyWindow.startAt,
        endAt: item.estimatedReadyWindow.endAt instanceof Date ? item.estimatedReadyWindow.endAt.toISOString() : item.estimatedReadyWindow.endAt,
        timeZone: item.estimatedReadyWindow.timeZone,
        basis: item.estimatedReadyWindow.basis
      } : undefined
    }))
  }, { headers: NO_STORE });
}

export async function PATCH(request: Request) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "Sign in to update notifications." }, { status: 401, headers: NO_STORE });
  const body = await request.json().catch(() => null);
  const id = typeof body?.id === "string" ? body.id : "";
  if (!ObjectId.isValid(id)) return NextResponse.json({ error: "A valid notification ID is required." }, { status: 400, headers: NO_STORE });
  const db = await getDatabase();
  const result = await db.collection("customer_notifications").updateOne(
    { _id: new ObjectId(id), buyerId: user._id },
    { $set: { readAt: new Date() } }
  );
  if (!result.matchedCount) return NextResponse.json({ error: "Notification not found." }, { status: 404, headers: NO_STORE });
  return NextResponse.json({ ok: true }, { headers: NO_STORE });
}
