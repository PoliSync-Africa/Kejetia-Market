import { NextResponse } from "next/server";
import { ObjectId } from "mongodb";
import { getCurrentUser } from "@/lib/auth";
import { getDatabase, getMongoClient } from "@/lib/mongodb";
import { readJsonObjectLimited } from "@/lib/limited-json";

export const dynamic = "force-dynamic";
const NO_STORE = { "Cache-Control": "no-store, private" };
const MAX_COVER_LETTER = 5000;
type Context = { params: Promise<{ id: string }> };

export async function POST(request: Request, context: Context) {
  const applicant = await getCurrentUser();
  if (!applicant) return NextResponse.json({ error: "Sign in before applying for a job." }, { status: 401, headers: NO_STORE });
  const { id } = await context.params;
  if (!ObjectId.isValid(id)) return NextResponse.json({ error: "This vacancy is unavailable." }, { status: 404, headers: NO_STORE });
  const parsed = await readJsonObjectLimited(request, 8 * 1024);
  if (parsed.kind !== "ok") return NextResponse.json({ error: "Provide a valid application." }, { status: parsed.kind === "too_large" ? 413 : 400, headers: NO_STORE });
  const coverLetter = typeof parsed.value.coverLetter === "string" ? parsed.value.coverLetter.trim() : "";
  if (coverLetter.length < 20 || coverLetter.length > MAX_COVER_LETTER) {
    return NextResponse.json({ error: "Your cover letter must be between 20 and 5,000 characters." }, { status: 400, headers: NO_STORE });
  }

  const db = await getDatabase();
  const now = new Date();
  const vacancy = await db.collection("job_vacancies").findOne({
    _id: new ObjectId(id),
    status: "published",
    paymentStatus: "verified",
    expiresAt: { $gt: now },
    applicationMethods: "kejetia"
  }, { projection: { _id: 1, ownerId: 1, title: 1, employerName: 1, expiresAt: 1 } });
  if (!vacancy) return NextResponse.json({ error: "This vacancy is no longer accepting applications through Kejetia." }, { status: 404, headers: NO_STORE });
  if (String(vacancy.ownerId) === String(applicant._id)) return NextResponse.json({ error: "You cannot apply to your own vacancy." }, { status: 403, headers: NO_STORE });

  const profile = await db.collection("job_seeker_profiles").findOne({
    ownerId: applicant._id,
    status: "active",
    paymentStatus: "verified",
    expiresAt: { $gt: now }
  }, { projection: { profile: 1, expiresAt: 1 } });
  if (!profile) return NextResponse.json({ error: "Activate a current job-seeker profile before applying." }, { status: 409, headers: NO_STORE });

  const rawCvFileId = profile.profile?.cvFileId;
  let cvFileId: ObjectId | null = null;
  if (typeof rawCvFileId === "string" && rawCvFileId.trim()) {
    if (!ObjectId.isValid(rawCvFileId)) return NextResponse.json({ error: "The CV attached to your profile is invalid. Update your profile before applying." }, { status: 409, headers: NO_STORE });
    const cv = await db.collection("job_cv_files").findOne({ _id: new ObjectId(rawCvFileId), ownerId: applicant._id, deletedAt: { $exists: false } }, { projection: { _id: 1 } });
    if (!cv) return NextResponse.json({ error: "The CV attached to your profile is unavailable. Upload it again before applying." }, { status: 409, headers: NO_STORE });
    cvFileId = cv._id;
  }

  const applications = db.collection("job_applications");
  await applications.createIndex({ vacancyId: 1, applicantId: 1 }, { unique: true, name: "job_applications_vacancy_applicant_unique" });
  await applications.createIndex({ vacancyOwnerId: 1, createdAt: -1 }, { name: "job_applications_hirer_created" });
  const client = await getMongoClient();
  const session = client.startSession();
  try {
    let applicationId: ObjectId | null = null;
    await session.withTransaction(async () => {
      const existing = await applications.findOne({ vacancyId: vacancy._id, applicantId: applicant._id }, { session, projection: { _id: 1 } });
      if (existing) throw new Error("JOBS_APPLICATION_DUPLICATE");
      const inserted = await applications.insertOne({
        vacancyId: vacancy._id,
        vacancyOwnerId: vacancy.ownerId,
        applicantId: applicant._id,
        coverLetter,
        applicantProfile: {
          headline: String(profile.profile?.title || "").slice(0, 160),
          summary: String(profile.profile?.summary || "").slice(0, 12000),
          skills: Array.isArray(profile.profile?.skills) ? profile.profile.skills.slice(0, 50) : [],
          qualifications: String(profile.profile?.qualifications || "").slice(0, 5000),
          experience: String(profile.profile?.experience || "").slice(0, 5000),
          cvFileId
        },
        status: "submitted",
        createdAt: now,
        updatedAt: now
      }, { session });
      applicationId = inserted.insertedId;
      await db.collection("notifications").insertOne({
        recipientId: vacancy.ownerId,
        type: "job_application_received",
        title: "New job application",
        message: "A candidate has applied for " + String(vacancy.title || "your vacancy").slice(0, 160) + ".",
        read: false,
        createdAt: now,
        metadata: { vacancyId: vacancy._id.toString(), applicationId: inserted.insertedId.toString() }
      }, { session });
    });
    return NextResponse.json({ ok: true, applicationId: applicationId?.toString(), status: "submitted" }, { status: 201, headers: NO_STORE });
  } catch (error) {
    if (error instanceof Error && error.message === "JOBS_APPLICATION_DUPLICATE") {
      return NextResponse.json({ error: "You have already applied for this vacancy." }, { status: 409, headers: NO_STORE });
    }
    if (error && typeof error === "object" && "code" in error && error.code === 11000) {
      return NextResponse.json({ error: "You have already applied for this vacancy." }, { status: 409, headers: NO_STORE });
    }
    throw error;
  } finally {
    await session.endSession();
  }
}

export async function GET(_request: Request, context: Context) {
  const employer = await getCurrentUser();
  if (!employer) return NextResponse.json({ error: "Sign in to view applications." }, { status: 401, headers: NO_STORE });
  const { id } = await context.params;
  if (!ObjectId.isValid(id)) return NextResponse.json({ error: "Vacancy not found." }, { status: 404, headers: NO_STORE });
  const db = await getDatabase();
  const vacancy = await db.collection("job_vacancies").findOne({ _id: new ObjectId(id), ownerId: employer._id }, { projection: { _id: 1 } });
  if (!vacancy) return NextResponse.json({ error: "Vacancy not found." }, { status: 404, headers: NO_STORE });
  const applications = await db.collection("job_applications").find(
    { vacancyId: vacancy._id, vacancyOwnerId: employer._id },
    { projection: { vacancyId: 0, vacancyOwnerId: 0, applicantId: 0 } }
  ).sort({ createdAt: -1 }).limit(100).toArray();
  try {
    await db.collection("job_application_access_log").insertOne({
      actorId: employer._id, actorType: "hirer", action: "applications_listed",
      vacancyId: vacancy._id, resultCount: applications.length, createdAt: new Date()
    });
  } catch {
    return NextResponse.json({ error: "Application access could not be audited; no private application details were returned." }, { status: 503, headers: NO_STORE });
  }
  return NextResponse.json({ items: applications.map(item => ({ ...item, id: item._id.toString(), _id: undefined })) }, { headers: NO_STORE });
}
