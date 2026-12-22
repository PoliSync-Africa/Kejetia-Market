import { NextResponse } from "next/server";
import { ObjectId } from "mongodb";
import { getCurrentSuperAdmin } from "@/lib/super-admin-auth";
import { getDatabase } from "@/lib/mongodb";
import { COMPLAINT_CATEGORIES } from "@/lib/complaints.mjs";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";
const NO_STORE = { "Cache-Control": "no-store" };

type TimelineEvent = { at: string; kind: string; text: string };
const iso = (value: unknown) => (value instanceof Date && !Number.isNaN(value.getTime()) ? value.toISOString() : "");

/**
 * One account's recorded activity for tracing a reported or suspicious account:
 * sign-ins, listings, promotions and their payments, messaging activity,
 * notifications, complaints by and about the account, and sanctions. Every
 * view is written to the access log before private records are queried.
 */
export async function GET(request: Request) {
  const admin = await getCurrentSuperAdmin({ requireRecentMfa: true });
  if (!admin) return NextResponse.json({ error: "Super Admin access with recent MFA is required." }, { status: 403, headers: NO_STORE });
  const idText = new URL(request.url).searchParams.get("id") || "";
  if (!ObjectId.isValid(idText)) return NextResponse.json({ error: "Provide a valid account record ID." }, { status: 400, headers: NO_STORE });
  const id = new ObjectId(idText);
  const db = await getDatabase();
  const now = new Date();
  // Persist the access attempt before querying either the account record or its
  // private activity timeline, including attempts for IDs that do not resolve.
  try {
    await db.collection("super_admin_access_log").insertOne({
      actorId: admin._id,
      actorType: "super_admin",
      action: "super_admin_account_activity_viewed",
      targetType: "marketplace_account",
      targetId: id,
      createdAt: now
    });
  } catch {
    return NextResponse.json(
      { error: "Account activity is unavailable because access could not be recorded." },
      { status: 503, headers: NO_STORE }
    );
  }

  const account = await db.collection("users").findOne(
    { _id: id, role: { $in: ["buyer", "seller"] } },
    { projection: { firstName: 1, surname: 1, email: 1, phone: 1, role: 1, sellerStatus: 1, createdAt: 1, disabledAt: 1, deletionRequestedAt: 1, accountGovernance: 1, adsFrozen: 1, advertiserAccount: 1 } }
  );
  if (!account) return NextResponse.json({ error: "Marketplace account not found." }, { status: 404, headers: NO_STORE });

  const [sessions, activeSessions, listingTotal, listingsLive, listings, campaigns, sanctions, filed, about, messages, notifications] = await Promise.all([
    db.collection("sessions").find({ userId: id }, { projection: { createdAt: 1, expiresAt: 1 } }).sort({ createdAt: -1 }).limit(10).toArray(),
    db.collection("sessions").countDocuments({ userId: id, expiresAt: { $gt: now } }),
    db.collection("products").countDocuments({ sellerId: idText }),
    db.collection("products").countDocuments({ sellerId: idText, status: "active" }),
    db.collection("products").find({ sellerId: idText }, { projection: { name: 1, status: 1, createdAt: 1, updatedAt: 1 } }).sort({ updatedAt: -1 }).limit(10).toArray(),
    db.collection("advertising_campaigns").find({ advertiserUserId: id }, { projection: { name: 1, placement: 1, status: 1, billingStatus: 1, budget: 1, "payment.reference": 1, createdAt: 1, updatedAt: 1 } }).sort({ updatedAt: -1 }).limit(10).toArray(),
    db.collection("account_sanctions").find({ targetId: id }, { projection: { action: 1, reason: 1, status: 1, createdAt: 1 } }).sort({ createdAt: -1 }).limit(20).toArray(),
    db.collection("user_complaints").find({ reporterId: id }, { projection: { category: 1, status: 1, subject: 1, createdAt: 1 } }).sort({ createdAt: -1 }).limit(10).toArray(),
    db.collection("user_complaints").find({ targetAccountId: id }, { projection: { category: 1, status: 1, description: 1, createdAt: 1 } }).sort({ createdAt: -1 }).limit(10).toArray(),
    // Record messaging activity only. Never fetch or expose message bodies,
    // previews, attachments, or conversation content in this timeline.
    db.collection("seller_messages").find(
      { $or: [{ senderId: id }, { recipientId: id }] },
      { projection: { senderId: 1, recipientId: 1, createdAt: 1, readAt: 1 } }
    ).sort({ createdAt: -1 }).limit(20).toArray(),
    // Notification content can contain private information; timestamps and
    // read state are sufficient to show activity without exposing its body.
    db.collection("notifications").find(
      { recipientId: id },
      { projection: { createdAt: 1, read: 1, readAt: 1 } }
    ).sort({ createdAt: -1 }).limit(20).toArray()
  ]);
  const label = (category: unknown) => COMPLAINT_CATEGORIES[String(category)] || COMPLAINT_CATEGORIES.other;
  const timeline: TimelineEvent[] = [
    ...(iso(account.createdAt) ? [{ at: iso(account.createdAt), kind: "account", text: "Account created" }] : []),
    ...sessions.map(item => ({ at: iso(item.createdAt), kind: "sign-in", text: "Signed in" })),
    ...messages.map(item => ({
      at: iso(item.createdAt),
      kind: "message",
      text: item.senderId?.equals(id) ? "Sent a marketplace message" : "Received a marketplace message"
    })),
    ...notifications.map(item => ({
      at: iso(item.createdAt),
      kind: "notification",
      text: item.read === true || item.readAt ? "Notification marked as read" : "Notification received"
    })),
    ...listings.map(item => ({ at: iso(item.updatedAt) || iso(item.createdAt), kind: "listing", text: `Listing “${String(item.name || "Untitled")}” — ${String(item.status || "unknown")}` })),
    ...campaigns.map(item => ({ at: iso(item.updatedAt) || iso(item.createdAt), kind: "promotion", text: `Promotion “${String(item.name || "Untitled")}” — ${String(item.status || "unknown")}, billing ${String(item.billingStatus || "unknown")}${typeof item.payment?.reference === "string" && item.payment.reference ? `, payment reference ${item.payment.reference}` : ""}` })),
    ...sanctions.map(item => ({ at: iso(item.createdAt), kind: "sanction", text: `${String(item.action || "action").replaceAll("_", " ")}: ${String(item.reason || "")}` })),
    ...filed.map(item => ({ at: iso(item.createdAt), kind: "complaint filed", text: `${label(item.category)} — ${String(item.status || "submitted").replaceAll("_", " ")}` })),
    ...about.map(item => ({ at: iso(item.createdAt), kind: "reported", text: `Reported: ${label(item.category)} — ${String(item.status || "submitted").replaceAll("_", " ")}` }))
  ].filter(event => event.at).sort((a, b) => b.at.localeCompare(a.at)).slice(0, 60);

  return NextResponse.json({
    account: {
      id: idText,
      name: [account.firstName, account.surname].filter(Boolean).join(" ") || "Unnamed account",
      email: typeof account.email === "string" ? account.email : null,
      phone: typeof account.phone === "string" ? account.phone : null,
      role: account.advertiserAccount === true ? "business" : String(account.role || ""),
      sellerStatus: typeof account.sellerStatus === "string" ? account.sellerStatus : null,
      status: account.accountGovernance?.status === "suspended" ? "suspended" : account.disabledAt ? "disabled" : account.deletionRequestedAt ? "deletion_requested" : "active",
      adsFrozen: Boolean(account.adsFrozen),
      createdAt: iso(account.createdAt) || null
    },
    totals: { activeSessions, lastSignIn: iso(sessions[0]?.createdAt) || null, listings: listingTotal, liveListings: listingsLive, promotions: campaigns.length, recentMessages: messages.length, recentNotifications: notifications.length, sanctions: sanctions.length, complaintsFiled: filed.length, complaintsAbout: about.length },
    timeline,
    note: "Shows recorded sign-ins, listings, promotions, message activity, notification activity, complaints and sanctions. Message bodies, notification content, device details and location are not exposed in this timeline."
  }, { headers: NO_STORE });
}
