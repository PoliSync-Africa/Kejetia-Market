import { NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth";
import { getDatabase } from "@/lib/mongodb";

export const dynamic = "force-dynamic";
const NO_STORE = { "Cache-Control": "no-store, private" };

export async function GET() {
  const applicant = await getCurrentUser();
  if (!applicant) return NextResponse.json({ error: "Sign in to view jobs you have applied for." }, { status: 401, headers: NO_STORE });
  const db = await getDatabase();
  const applications = await db.collection("job_applications").find(
    { applicantId: applicant._id },
    { projection: { applicantId: 0, applicantContact: 0, applicantProfile: 0, vacancyOwnerId: 0, coverLetter: 0, statusHistory: 0 } }
  ).sort({ createdAt: -1, _id: -1 }).limit(100).toArray();
  const vacancyIds = applications.map(item => item.vacancyId).filter(Boolean);
  const vacancies = vacancyIds.length
    ? await db.collection("job_vacancies").find({ _id: { $in: vacancyIds } }, {
        projection: { title: 1, employerName: 1, location: 1, status: 1, expiresAt: 1 }
      }).toArray()
    : [];
  const vacancyById = new Map(vacancies.map(vacancy => [String(vacancy._id), vacancy]));
  return NextResponse.json({
    items: applications.map(application => {
      const vacancy = vacancyById.get(String(application.vacancyId));
      return {
        id: String(application._id),
        vacancyId: String(application.vacancyId),
        title: String(vacancy?.title || "Vacancy no longer available"),
        employerName: String(vacancy?.employerName || ""),
        location: String(vacancy?.location || ""),
        vacancyStatus: String(vacancy?.status || "unavailable"),
        status: String(application.status || "submitted"),
        createdAt: application.createdAt instanceof Date ? application.createdAt.toISOString() : null,
        updatedAt: application.updatedAt instanceof Date ? application.updatedAt.toISOString() : null
      };
    })
  }, { headers: NO_STORE });
}
