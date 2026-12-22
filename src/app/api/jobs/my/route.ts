import { NextResponse } from "next/server";
import { ObjectId } from "mongodb";
import { getMongoClient } from "@/lib/mongodb";
import { readJsonObjectLimited } from "@/lib/limited-json";
import { getCurrentUser } from "@/lib/auth";
import { getDatabase } from "@/lib/mongodb";

export const dynamic = "force-dynamic";
const NO_STORE = { "Cache-Control": "no-store, private" };

export async function GET() {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "Sign in to view your Jobs & Careers records." }, { status: 401, headers: NO_STORE });
  const db = await getDatabase();
  const [profile, vacancies] = await Promise.all([
    db.collection("job_seeker_profiles").findOne({ ownerId: user._id }, { projection: { ownerId: 0, paymentReference: 0 } }),
    db.collection("job_vacancies").find({ ownerId: user._id }, { projection: {
      ownerId: 0, paymentReference: 0, applicationEmail: 0, applicationPhone: 0, applicationUrl: 0, contactPreferences: 0
    }}).sort({ createdAt: -1, _id: -1 }).limit(100).toArray()
  ]);
  return NextResponse.json({
    profile: profile ? {
      id: profile._id.toString(),
      title: String(profile.profile?.title || "Job-seeker profile"),
      summary: String(profile.profile?.summary || ""),
      discoverable: profile.discoverable === true,
      status: String(profile.status || "unknown"),
      paymentStatus: String(profile.paymentStatus || "unknown"),
      activatedAt: profile.activatedAt instanceof Date ? profile.activatedAt.toISOString() : null,
      expiresAt: profile.expiresAt instanceof Date ? profile.expiresAt.toISOString() : null
    } : null,
    vacancies: vacancies.map(vacancy => ({
      id: vacancy._id.toString(),
      title: String(vacancy.title || "Untitled vacancy"),
      status: String(vacancy.status || "unknown"),
      paymentStatus: String(vacancy.paymentStatus || "unknown"),
      publishedAt: vacancy.publishedAt instanceof Date ? vacancy.publishedAt.toISOString() : null,
      expiresAt: vacancy.expiresAt instanceof Date ? vacancy.expiresAt.toISOString() : null,
      createdAt: vacancy.createdAt instanceof Date ? vacancy.createdAt.toISOString() : null
    }))
  }, { headers: NO_STORE });
}

export async function PATCH(request: Request) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "Sign in to manage your vacancies." }, { status: 401, headers: NO_STORE });
  const parsed = await readJsonObjectLimited(request, 4 * 1024);
  if (parsed.kind !== "ok") return NextResponse.json({ error: "Provide a vacancy ID, action and reason." }, { status: parsed.kind === "too_large" ? 413 : 400, headers: NO_STORE });
  const vacancyId = typeof parsed.value.vacancyId === "string" ? parsed.value.vacancyId : "";
  const action = String(parsed.value.action || "");
  const reason = typeof parsed.value.reason === "string" ? parsed.value.reason.trim().slice(0, 500) : "";
  if (!ObjectId.isValid(vacancyId) || !["pause", "resume", "close", "fill"].includes(action)) return NextResponse.json({ error: "Provide a valid vacancy and supported lifecycle action." }, { status: 400, headers: NO_STORE });
  if (reason.length < 5) return NextResponse.json({ error: "Provide a reason of at least five characters." }, { status: 400, headers: NO_STORE });

  const db = await getDatabase();
  const vacancy = await db.collection("job_vacancies").findOne({ _id: new ObjectId(vacancyId), ownerId: user._id });
  if (!vacancy) return NextResponse.json({ error: "Vacancy not found for this account." }, { status: 404, headers: NO_STORE });
  const allowed = action === "pause" ? vacancy.status === "published"
    : action === "resume" ? vacancy.status === "paused"
    : ["close", "fill"].includes(action) && ["published", "paused"].includes(String(vacancy.status));
  if (!allowed) return NextResponse.json({ error: "That lifecycle action is not available for the current vacancy status." }, { status: 409, headers: NO_STORE });
  const now = new Date();
  if (action === "resume") {
    const paymentEligible = vacancy.paymentStatus === "verified" || (vacancy.isOfficial === true && vacancy.paymentStatus === "exempt");
    if (!paymentEligible || !(vacancy.expiresAt instanceof Date) || vacancy.expiresAt <= now) return NextResponse.json({ error: "This vacancy has expired or has no verified activation. Renew or create a new vacancy instead." }, { status: 409, headers: NO_STORE });
  }
  const status = action === "pause" ? "paused" : action === "resume" ? "published" : action === "fill" ? "filled" : "closed";
  const client = await getMongoClient();
  const session = client.startSession();
  try {
    await session.withTransaction(async () => {
      const updated = await db.collection("job_vacancies").updateOne(
        { _id: vacancy._id, ownerId: user._id, status: vacancy.status },
        { $set: { status, statusNote: reason, updatedAt: now, ...(action === "close" || action === "fill" ? { closedAt: now } : {}) },
          $push: { statusHistory: { status, reason, actorId: user._id, createdAt: now } } },
        { session }
      );
      if (updated.modifiedCount !== 1) throw new Error("JOBS_VACANCY_STATE_CHANGED");
    });
  } catch (error) {
    if (error instanceof Error && error.message === "JOBS_VACANCY_STATE_CHANGED") return NextResponse.json({ error: "The vacancy changed in another session. Refresh and retry." }, { status: 409, headers: NO_STORE });
    throw error;
  } finally { await session.endSession(); }
  return NextResponse.json({ ok: true, id: vacancyId, status, message: "Vacancy updated." }, { headers: NO_STORE });
}
