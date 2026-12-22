import { NextResponse } from "next/server";
import { getDatabase } from "@/lib/mongodb";

export const dynamic = "force-dynamic";
const NO_STORE = { "Cache-Control": "no-store" };
const PAGE_SIZE = 20;

function escapeRegex(value: string) {
  return value.replace(/[.*+?^$\u007b\u007d()|[\]\\]/g, "\\$&");
}

export async function GET(request: Request) {
  const params = new URL(request.url).searchParams;
  const q = (params.get("q") || "").trim().slice(0, 100);
  const page = Number(params.get("page") || 1);
  if (!Number.isSafeInteger(page) || page < 1 || page > 1000) {
    return NextResponse.json({ error: "Invalid page number." }, { status: 400, headers: NO_STORE });
  }
  const db = await getDatabase();
  const now = new Date();
  const filter: Record<string, unknown> = {
    status: "active",
    paymentStatus: "verified",
    discoverable: true,
    expiresAt: { $gt: now }
  };
  if (q) {
    const pattern = new RegExp(escapeRegex(q), "i");
    filter.$or = [
      { "profile.title": pattern }, { "profile.summary": pattern },
      { "profile.skills": pattern }, { "profile.qualifications": pattern },
      { "profile.experience": pattern }, { "profile.location": pattern }
    ];
  }
  const collection = db.collection("job_seeker_profiles");
  const [rows, total] = await Promise.all([
    collection.find(filter, { projection: { ownerId: 0, paymentReference: 0, profile: 1, expiresAt: 1, activatedAt: 1 } })
      .sort({ activatedAt: -1, _id: -1 }).skip((page - 1) * PAGE_SIZE).limit(PAGE_SIZE).toArray(),
    collection.countDocuments(filter)
  ]);
  return NextResponse.json({
    items: rows.map(row => ({
      id: row._id.toString(),
      headline: String(row.profile?.title || "Job seeker").slice(0, 160),
      summary: String(row.profile?.summary || "").slice(0, 1200),
      skills: Array.isArray(row.profile?.skills) ? row.profile.skills.slice(0, 30).map((skill: unknown) => String(skill).slice(0, 80)) : [],
      qualifications: String(row.profile?.qualifications || "").slice(0, 1500),
      experience: String(row.profile?.experience || "").slice(0, 1500),
      location: String(row.profile?.location || "Ghana").slice(0, 100),
      availability: String(row.profile?.availability || "").slice(0, 100),
      expiresAt: row.expiresAt instanceof Date ? row.expiresAt.toISOString() : null
    })),
    pagination: { page, pageSize: PAGE_SIZE, total, totalPages: Math.ceil(total / PAGE_SIZE), hasNextPage: page * PAGE_SIZE < total }
  }, { headers: NO_STORE });
}
