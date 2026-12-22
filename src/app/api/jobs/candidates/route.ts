import { NextResponse } from "next/server";
import { ObjectId } from "mongodb";
import { getDatabase } from "@/lib/mongodb";

export const dynamic = "force-dynamic";
const NO_STORE = { "Cache-Control": "no-store" };
const PAGE_SIZE = 20;

let indexesPromise: Promise<void> | null = null;
async function ensureIndexes(db: Awaited<ReturnType<typeof getDatabase>>) {
  if (!indexesPromise) {
    indexesPromise = db.collection("job_seeker_profiles").createIndex(
      { status: 1, discoverable: 1, expiresAt: 1, activatedAt: -1 },
      { name: "job_seeker_profiles_public_discovery" }
    ).then(() => undefined).catch(error => { indexesPromise = null; throw error; });
  }
  await indexesPromise;
}

export async function GET(request: Request) {
  const url = new URL(request.url);
  const q = (url.searchParams.get("q") || "").trim().slice(0, 100);
  const location = (url.searchParams.get("location") || "").trim().slice(0, 80);
  const page = Number(url.searchParams.get("page") || "1");
  if (!Number.isSafeInteger(page) || page < 1 || page > 1000) return NextResponse.json({ error: "Invalid page number." }, { status: 400, headers: NO_STORE });
  const db = await getDatabase();
  await ensureIndexes(db);
  const now = new Date();
  const filter: Record<string, unknown> = { status: "active", paymentStatus: "verified", discoverable: true, expiresAt: { $gt: now } };
  if (q) {
    const escaped = q.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    const pattern = new RegExp(escaped, "i");
    filter.$or = [{ "profile.title": pattern }, { "profile.summary": pattern }, { "profile.skills": pattern }, { "profile.qualifications": pattern }, { "profile.experience": pattern }, { "profile.education": pattern }, { "profile.location": pattern }];
  }
  if (location) filter["profile.location"] = location;
  const profiles = db.collection("job_seeker_profiles");
  const [rows, total] = await Promise.all([
    profiles.find(filter, { projection: {
      _id: 1, ownerId: 1, profile: 1, activatedAt: 1, expiresAt: 1
    }}).sort({ activatedAt: -1, _id: -1 }).skip((page - 1) * PAGE_SIZE).limit(PAGE_SIZE).toArray(),
    profiles.countDocuments(filter)
  ]);
  const ownerIds = rows.map(row => row.ownerId).filter((value): value is ObjectId => value instanceof ObjectId);
  const owners = ownerIds.length ? await db.collection("users").find({ _id: { $in: ownerIds } }, { projection: { firstName: 1, surname: 1 } }).toArray() : [];
  const ownerNames = new Map(owners.map(owner => [owner._id.toString(), [owner.firstName, owner.surname].filter(Boolean).join(" ")]));
  const items = rows.map(row => {
    const profile = row.profile && typeof row.profile === "object" ? row.profile as Record<string, unknown> : {};
    const displayName = row.ownerId instanceof ObjectId ? ownerNames.get(row.ownerId.toString()) : "";
    return {
      id: row._id.toString(),
      displayName: displayName || "Job seeker",
      title: typeof profile.title === "string" ? profile.title : "Job seeker",
      summary: typeof profile.summary === "string" ? profile.summary.slice(0, 2000) : "",
      skills: Array.isArray(profile.skills) ? profile.skills.filter((value: unknown) => typeof value === "string").slice(0, 30) : [],
      qualifications: typeof profile.qualifications === "string" ? profile.qualifications.slice(0, 2000) : "",
      experience: typeof profile.experience === "string" ? profile.experience.slice(0, 2000) : "",
      education: typeof profile.education === "string" ? profile.education.slice(0, 1000) : "",
      location: typeof profile.location === "string" ? profile.location : "",
      employmentTypes: Array.isArray(profile.employmentTypes) ? profile.employmentTypes.filter((value: unknown) => typeof value === "string").slice(0, 10) : typeof profile.employmentTypes === "string" ? profile.employmentTypes.split(",").map(value => value.trim()).filter(Boolean).slice(0, 10) : [],
      availability: typeof profile.availability === "string" ? profile.availability.slice(0, 200) : "",
      activatedAt: row.activatedAt instanceof Date ? row.activatedAt.toISOString() : null,
      expiresAt: row.expiresAt instanceof Date ? row.expiresAt.toISOString() : null
    };
  });
  return NextResponse.json({ items, pagination: { page, pageSize: PAGE_SIZE, total, totalPages: Math.ceil(total / PAGE_SIZE), hasNextPage: page * PAGE_SIZE < total } }, { headers: NO_STORE });
}
