import { NextResponse } from "next/server";
import { ObjectId } from "mongodb";
import { getCurrentSuperAdmin } from "@/lib/super-admin-auth";
import { getDatabase } from "@/lib/mongodb";
import { readJsonObjectLimited } from "@/lib/limited-json";

export const dynamic = "force-dynamic";
const NO_STORE = { "Cache-Control": "no-store, private" };
type Context = { params: Promise<{ id: string }> };

export async function POST(request: Request, context: Context) {
  const admin = await getCurrentSuperAdmin({ requireRecentMfa: true });
  if (!admin) return NextResponse.json({ error: "Super Admin access with recent MFA is required." }, { status: 403, headers: NO_STORE });
  const { id } = await context.params;
  if (!ObjectId.isValid(id)) return NextResponse.json({ error: "Vacancy not found." }, { status: 404, headers: NO_STORE });
  const parsed = await readJsonObjectLimited(request, 4 * 1024);
  if (parsed.kind !== "ok") return NextResponse.json({ error: "Provide an access reason and pagination options." }, { status: parsed.kind === "too_large" ? 413 : 400, headers: NO_STORE });
  const reason = typeof parsed.value.reason === "string" ? parsed.value.reason.trim().slice(0, 500) : "";
  const page = Number(parsed.value.page || 1);
  const pageSize = Number(parsed.value.pageSize || 25);
  if (reason.length < 10) return NextResponse.json({ error: "Provide an access reason of at least 10 characters." }, { status: 400, headers: NO_STORE });
  if (!Number.isSafeInteger(page) || page < 1 || page > 10000 || !Number.isSafeInteger(pageSize) || pageSize < 1 || pageSize > 100) {
    return NextResponse.json({ error: "Invalid pagination." }, { status: 400, headers: NO_STORE });
  }
  const db = await getDatabase();
  const vacancyId = new ObjectId(id);
  const vacancy = await db.collection("job_vacancies").findOne({ _id: vacancyId }, { projection: { _id: 1, title: 1 } });
  if (!vacancy) return NextResponse.json({ error: "Vacancy not found." }, { status: 404, headers: NO_STORE });
  const applications = db.collection("job_applications");
  try {
    await db.collection("admin_private_record_access_log").insertOne({
      actorId: admin._id, actorType: "super_admin", action: "private_record_viewed",
      recordType: "job_applications", vacancyId, reason, page, pageSize,
      outcome: "authorized", createdAt: new Date()
    });
  } catch {
    return NextResponse.json({ error: "Application access could not be audited; no private application details were returned." }, { status: 503, headers: NO_STORE });
  }
  const [total, items] = await Promise.all([
    applications.countDocuments({ vacancyId }),
    applications.find({ vacancyId }, { projection: { vacancyId: 0, vacancyOwnerId: 0 } })
      .sort({ createdAt: -1, _id: -1 }).skip((page - 1) * pageSize).limit(pageSize).toArray()
  ]);
  return NextResponse.json({
    vacancy: { id: vacancyId.toString(), title: vacancy.title },
    items: items.map(item => ({
      id: item._id.toString(),
      applicantId: item.applicantId instanceof ObjectId ? item.applicantId.toString() : null,
      coverLetter: item.coverLetter || "",
      applicantContact: item.applicantContact || {},
      applicantProfile: {
        ...(item.applicantProfile || {}),
        cvFileId: item.applicantProfile?.cvFileId instanceof ObjectId ? item.applicantProfile.cvFileId.toString() : null
      },
      status: item.status || "submitted",
      createdAt: item.createdAt instanceof Date ? item.createdAt.toISOString() : null
    })),
    pagination: { page, pageSize, total, totalPages: Math.ceil(total / pageSize) }
  }, { headers: NO_STORE });
}
