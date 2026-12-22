import { NextResponse } from "next/server";
import { ObjectId } from "mongodb";
import { getCurrentUser } from "@/lib/auth";
import { getDatabase, getMongoClient } from "@/lib/mongodb";
import { readJsonObjectLimited } from "@/lib/limited-json";
import { consumeAuthRateLimit } from "@/lib/auth-rate-limits";

export const dynamic = "force-dynamic";
const NO_STORE = { "Cache-Control": "no-store, private" };
const STATUSES = ["submitted", "viewed", "shortlisted", "interview", "offer", "unsuccessful", "withdrawn"] as const;
const EMPLOYER_STATUSES = ["viewed", "shortlisted", "interview", "offer", "unsuccessful"] as const;
const MAX_COVER_LETTER = 5000;

let indexesPromise: Promise<void> | null = null;
async function ensureIndexes(db: Awaited<ReturnType<typeof getDatabase>>) {
  if (!indexesPromise) {
    indexesPromise = Promise.all([
      db.collection("job_applications").createIndex({ vacancyId: 1, applicantId: 1 }, { unique: true, name: "job_applications_vacancy_applicant_unique" }),
      db.collection("job_applications").createIndex({ applicantId: 1, createdAt: -1 }, { name: "job_applications_applicant_created" }),
      db.collection("job_applications").createIndex({ employerId: 1, createdAt: -1 }, { name: "job_applications_employer_created" })
    ]).then(() => undefined).catch(error => { indexesPromise = null; throw error; });
  }
  await indexesPromise;
}

export async function GET() {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "Sign in to view your applications." }, { status: 401, headers: NO_STORE });
  const db = await getDatabase();
  await ensureIndexes(db);
  const rows = await db.collection("job_applications").find({
    $or: [{ applicantId: user._id }, { employerId: user._id }]
  }).sort({ updatedAt: -1, _id: -1 }).limit(100).toArray();
  const items = await Promise.all(rows.map(async row => {
    const isApplicant = row.applicantId instanceof ObjectId && row.applicantId.equals(user._id);
    const [vacancy, applicant] = await Promise.all([
      db.collection("job_vacancies").findOne({ _id: row.vacancyId }, { projection: { title: 1, employerName: 1, location: 1, status: 1, expiresAt: 1 } }),
      isApplicant ? Promise.resolve(null) : db.collection("users").findOne({ _id: row.applicantId }, { projection: { firstName: 1, surname: 1 } })
    ]);
    return {
      id: row._id.toString(),
      vacancyId: row.vacancyId instanceof ObjectId ? row.vacancyId.toString() : "",
      vacancyTitle: String(vacancy?.title || "Vacancy no longer available"),
      employerName: String(vacancy?.employerName || "Employer"),
      location: String(vacancy?.location || ""),
      perspective: isApplicant ? "applicant" : "employer",
      applicantName: isApplicant ? undefined : [applicant?.firstName, applicant?.surname].filter(Boolean).join(" ") || "Applicant",
      coverLetter: String(row.coverLetter || ""),
      cvFileId: !isApplicant && row.cvFileId instanceof ObjectId ? row.cvFileId.toString() : null,
      status: String(row.status || "submitted"),
      statusHistory: Array.isArray(row.statusHistory) ? row.statusHistory.slice(-20).map((entry: Record<string, unknown>) => ({ status: String(entry.status || ""), createdAt: entry.createdAt instanceof Date ? entry.createdAt.toISOString() : null })) : [],
      createdAt: row.createdAt instanceof Date ? row.createdAt.toISOString() : null,
      updatedAt: row.updatedAt instanceof Date ? row.updatedAt.toISOString() : null
    };
  }));
  return NextResponse.json({ items }, { headers: NO_STORE });
}

export async function POST(request: Request) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "Sign in to apply for a job." }, { status: 401, headers: NO_STORE });
  const parsed = await readJsonObjectLimited(request, 12 * 1024);
  if (parsed.kind !== "ok") return NextResponse.json({ error: "Provide valid application details." }, { status: parsed.kind === "too_large" ? 413 : 400, headers: NO_STORE });
  const vacancyIdText = typeof parsed.value.vacancyId === "string" ? parsed.value.vacancyId : "";
  const coverLetter = typeof parsed.value.coverLetter === "string" ? parsed.value.coverLetter.trim().slice(0, MAX_COVER_LETTER) : "";
  const cvFileIdText = typeof parsed.value.cvFileId === "string" ? parsed.value.cvFileId : "";
  if (!ObjectId.isValid(vacancyIdText)) return NextResponse.json({ error: "Choose a valid published vacancy." }, { status: 400, headers: NO_STORE });
  const db = await getDatabase();
  const allowed = await consumeAuthRateLimit(db, "jobs-apply:" + user._id.toString(), 20, 60 * 60 * 1000);
  if (!allowed) return NextResponse.json({ error: "You have submitted many applications recently. Try again later." }, { status: 429, headers: NO_STORE });
  await ensureIndexes(db);
  const now = new Date();
  const vacancy = await db.collection("job_vacancies").findOne({
    _id: new ObjectId(vacancyIdText),
    status: "published",
    expiresAt: { $gt: now },
    applicationMethods: "kejetia",
    $and: [
      { $or: [{ paymentStatus: "verified" }, { isOfficial: true, paymentStatus: "exempt" }] },
      { $or: [{ deadline: { $exists: false } }, { deadline: null }, { deadline: { $gt: now } }] }
    ]
  }, { projection: { ownerId: 1, title: 1, employerName: 1, expiresAt: 1 } });
  if (!vacancy || !(vacancy.ownerId instanceof ObjectId)) return NextResponse.json({ error: "This vacancy is unavailable or does not accept applications on Kejetia." }, { status: 404, headers: NO_STORE });
  let cvFileId: ObjectId | null = null;
  if (cvFileIdText) {
    if (!ObjectId.isValid(cvFileIdText)) return NextResponse.json({ error: "Choose a valid private CV file." }, { status: 400, headers: NO_STORE });
    const file = await db.collection("job_cv_files").findOne({ _id: new ObjectId(cvFileIdText), ownerId: user._id, status: "active" }, { projection: { _id: 1 } });
    if (!file) return NextResponse.json({ error: "You can attach only a CV uploaded to your own Kejetia account." }, { status: 400, headers: NO_STORE });
    cvFileId = file._id;
  }
  if (vacancy.ownerId.equals(user._id)) return NextResponse.json({ error: "You cannot apply to your own vacancy." }, { status: 403, headers: NO_STORE });
  const existing = await db.collection("job_applications").findOne({ vacancyId: vacancy._id, applicantId: user._id });
  if (existing) return NextResponse.json({ error: "You have already applied for this vacancy.", applicationId: existing._id.toString(), status: existing.status }, { status: 409, headers: NO_STORE });
  const document = {
    vacancyId: vacancy._id,
    applicantId: user._id,
    employerId: vacancy.ownerId,
    coverLetter,
    ...(cvFileId ? { cvFileId } : {}),
    status: "submitted",
    statusHistory: [{ status: "submitted", actorId: user._id, createdAt: now }],
    createdAt: now,
    updatedAt: now
  };
  const client = await getMongoClient();
  const session = client.startSession();
  let insertedId: ObjectId | null = null;
  try {
    await session.withTransaction(async () => {
      const result = await db.collection("job_applications").insertOne(document, { session });
      insertedId = result.insertedId;
      await db.collection("notifications").insertOne({
        recipientId: vacancy.ownerId,
        type: "job_application_received",
        title: "New job application",
        message: "A candidate has applied for " + String(vacancy.title || "your vacancy").slice(0, 160) + ".",
        read: false,
        createdAt: new Date(),
        metadata: { vacancyId: vacancy._id.toString(), applicationId: result.insertedId.toString() }
      }, { session });
      await db.collection("notifications").insertOne({
        recipientId: user._id,
        type: "job_application_submitted",
        title: "Application submitted",
        message: "Your application for " + String(vacancy.title || "the vacancy").slice(0, 160) + " was submitted.",
        read: false,
        createdAt: new Date(),
        metadata: { vacancyId: vacancy._id.toString(), applicationId: result.insertedId.toString() }
      }, { session });
    });
    return NextResponse.json({ ok: true, id: insertedId?.toString(), status: "submitted" }, { status: 201, headers: NO_STORE });
  } catch (error) {
    if (error && typeof error === "object" && "code" in error && error.code === 11000) {
      return NextResponse.json({ error: "You have already applied for this vacancy." }, { status: 409, headers: NO_STORE });
    }
    throw error;
  } finally {
    await session.endSession();
  }
}

export async function PATCH(request: Request) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "Sign in to update an application." }, { status: 401, headers: NO_STORE });
  const parsed = await readJsonObjectLimited(request, 4 * 1024);
  if (parsed.kind !== "ok") return NextResponse.json({ error: "Provide an application ID and status." }, { status: parsed.kind === "too_large" ? 413 : 400, headers: NO_STORE });
  const idText = typeof parsed.value.id === "string" ? parsed.value.id : "";
  const status = String(parsed.value.status || "");
  const isWithdrawal = status === "withdrawn";
  if (!ObjectId.isValid(idText) || (!isWithdrawal && !(EMPLOYER_STATUSES as readonly string[]).includes(status))) {
    return NextResponse.json({ error: "Provide a valid application ID and supported employer status." }, { status: 400, headers: NO_STORE });
  }
  const db = await getDatabase();
  await ensureIndexes(db);
  const applications = db.collection("job_applications");
  const application = await applications.findOne({ _id: new ObjectId(idText), ...(isWithdrawal ? { applicantId: user._id } : { employerId: user._id }) });
  if (!application) return NextResponse.json({ error: isWithdrawal ? "Application not found for your account." : "Application not found for a vacancy you own." }, { status: 404, headers: NO_STORE });
  if (application.status === "withdrawn" || application.status === "unsuccessful" || application.status === "offer") {
    return NextResponse.json({ error: "This application is in a final state and cannot be changed from this screen." }, { status: 409, headers: NO_STORE });
  }
  if (application.status === status) return NextResponse.json({ ok: true, unchanged: true, status }, { headers: NO_STORE });
  const now = new Date();
  const client = await getMongoClient();
  const session = client.startSession();
  try {
    await session.withTransaction(async () => {
      const updated = await applications.updateOne(
        { _id: application._id, ...(isWithdrawal ? { applicantId: user._id } : { employerId: user._id }), status: application.status },
        { $set: { status, updatedAt: now }, $push: { statusHistory: { status, actorId: user._id, createdAt: now } } },
        { session }
      );
      if (updated.modifiedCount !== 1) throw new Error("JOB_APPLICATION_STATE_CHANGED");
      await db.collection("notifications").insertOne({
        recipientId: isWithdrawal ? application.employerId : application.applicantId,
        type: isWithdrawal ? "job_application_withdrawn" : "job_application_status_changed",
        title: isWithdrawal ? "Candidate withdrew an application" : "Application status updated",
        message: isWithdrawal ? "A candidate withdrew an application for a vacancy you own." : "Your application status changed to " + status.replaceAll("_", " ") + ".",
        read: false,
        createdAt: now,
        metadata: { applicationId: application._id.toString(), status }
      }, { session });
    });
  } catch (error) {
    if (error instanceof Error && error.message === "JOB_APPLICATION_STATE_CHANGED") {
      return NextResponse.json({ error: "Application changed in another session. Refresh and try again." }, { status: 409, headers: NO_STORE });
    }
    throw error;
  } finally { await session.endSession(); }
  return NextResponse.json({ ok: true, status }, { headers: NO_STORE });
}
