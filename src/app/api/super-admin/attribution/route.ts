import { NextResponse } from "next/server";
import { getCurrentSuperAdmin } from "@/lib/super-admin-auth";
import { getDatabase } from "@/lib/mongodb";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";
const NO_STORE = { "Cache-Control": "no-store" };

function parseDate(value: string | null, endOfDay = false) {
  if (!value) return null;
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return null;
  const date = new Date(value + (endOfDay ? "T23:59:59.999Z" : "T00:00:00.000Z"));
  return Number.isNaN(date.getTime()) ? null : date;
}

export async function GET(request: Request) {
  const actor = await getCurrentSuperAdmin({ requireRecentMfa: true });
  if (!actor) return NextResponse.json({ error: "Recent Super Admin verification is required." }, { status: 403, headers: NO_STORE });
  const url = new URL(request.url);
  const from = parseDate(url.searchParams.get("from"));
  const to = parseDate(url.searchParams.get("to"), true);
  if ((url.searchParams.has("from") && !from) || (url.searchParams.has("to") && !to) || (from && to && from > to)) {
    return NextResponse.json({ error: "Choose a valid registration date range." }, { status: 400, headers: NO_STORE });
  }
  const dateFilter = from || to ? { $and: [
    ...(from ? [{ $expr: { $gte: [{ $ifNull: ["$submittedAt", { $ifNull: ["$createdAt", "$updatedAt"] }] }, from] } }] : []),
    ...(to ? [{ $expr: { $lte: [{ $ifNull: ["$submittedAt", { $ifNull: ["$createdAt", "$updatedAt"] }] }, to] } }] : [])
  ] } : {};
  try {
    const db = await getDatabase();
    const profiles = db.collection("seller_profiles");
    const sourceCounts = await profiles.aggregate([
      { $match: dateFilter },
      { $project: { source: { $ifNull: ["$referralSource", "not_recorded"] } } },
      { $group: { _id: "$source", count: { $sum: 1 } } },
      { $sort: { count: -1, _id: 1 } }
    ]).toArray();
    const total = await profiles.countDocuments(dateFilter);
    const missingAttribution = await profiles.countDocuments({ ...dateFilter, $or: [
      { referralSource: { $exists: false } }, { referralSource: "" }, { referralSource: null }
    ] });
    const rows = await profiles.find(dateFilter, {
      projection: { userId: 1, referralSource: 1, referralOther: 1, submittedAt: 1, createdAt: 1, updatedAt: 1, status: 1, storeName: 1 }
    }).sort({ submittedAt: -1, createdAt: -1, updatedAt: -1 }).limit(250).toArray();
    const userIds = rows.map(row => row.userId).filter((id): id is import("mongodb").ObjectId => id instanceof (requireObjectId()));
    const users = userIds.length ? await db.collection("users").find({ _id: { $in: userIds } }, {
      projection: { _id: 1, sellerStatus: 1, role: 1 }
    }).toArray() : [];
    const usersById = new Map(users.map(user => [String(user._id), user]));
    const records = rows.map(row => {
      const user = usersById.get(String(row.userId));
      return {
        accountId: String(row.userId || ""),
        source: typeof row.referralSource === "string" && row.referralSource ? row.referralSource : "not_recorded",
        sourceDetail: row.referralSource === "other" && typeof row.referralOther === "string" ? row.referralOther : "",
        registeredAt: row.submittedAt || row.createdAt || row.updatedAt || null,
        approvalStatus: user?.sellerStatus || row.status || "unknown"
      };
    });
    return NextResponse.json({
      metrics: { totalRegistrations: total, attributionCoverage: total ? Math.round(((total - missingAttribution) / total) * 100) : 0, missingAttribution },
      sourceCounts: sourceCounts.map(item => ({ source: String(item._id || "not_recorded"), count: Number(item.count || 0) })),
      records,
      recordLimit: 250
    }, { headers: NO_STORE });
  } catch {
    return NextResponse.json({ error: "Attribution records are temporarily unavailable." }, { status: 503, headers: NO_STORE });
  }
}

// Keep the ObjectId check tied to the MongoDB package without trusting client input.
function requireObjectId() {
  return ObjectIdClass;
}
import { ObjectId as ObjectIdClass } from "mongodb";
