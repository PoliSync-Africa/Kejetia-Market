import { NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth";
import { getDatabase } from "@/lib/mongodb";

export const dynamic = "force-dynamic";
const NO_STORE = { "Cache-Control": "no-store, private" };

export async function GET() {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "Sign in to view your Jobs & Careers records." }, { status: 401, headers: NO_STORE });
  const db = await getDatabase();
  const [profile, vacancies] = await Promise.all([
    db.collection("job_seeker_profiles").findOne({ ownerId: user._id }, {
      projection: { ownerId: 0, paymentReference: 0, authorizationCode: 0, customerEmail: 0 }
    }),
    db.collection("job_vacancies").find({ ownerId: user._id }, {
      projection: { authorizationCode: 0, customerEmail: 0, paymentReference: 0 }
    }).sort({ createdAt: -1, _id: -1 }).limit(50).toArray()
  ]);
  const counts = await Promise.all(vacancies.map(vacancy => db.collection("job_applications").countDocuments({ vacancyId: vacancy._id, vacancyOwnerId: user._id })));
  return NextResponse.json({
    profile: profile ? {
      id: profile._id.toString(), content: profile.profile || {}, status: String(profile.status || "unknown"),
      paymentStatus: String(profile.paymentStatus || "unknown"), discoverable: profile.discoverable === true,
      expiresAt: profile.expiresAt instanceof Date ? profile.expiresAt.toISOString() : null
    } : null,
    vacancies: vacancies.map((vacancy, index) => ({
      id: vacancy._id.toString(), title: String(vacancy.title || "Untitled vacancy"),
      employerName: String(vacancy.employerName || ""), location: String(vacancy.location || ""),
      description: String(vacancy.description || ""), skills: Array.isArray(vacancy.skills) ? vacancy.skills : [],
      qualifications: String(vacancy.qualifications || ""), experience: String(vacancy.experience || ""),
      applicationMethods: Array.isArray(vacancy.applicationMethods) ? vacancy.applicationMethods : [],
      applicationEmail: String(vacancy.applicationEmail || ""), applicationPhone: String(vacancy.applicationPhone || ""),
      applicationUrl: String(vacancy.applicationUrl || ""), employmentType: String(vacancy.employmentType || ""),
      workplaceArrangement: String(vacancy.workplaceArrangement || ""), status: String(vacancy.status || "unknown"),
      paymentStatus: String(vacancy.paymentStatus || "unknown"), official: vacancy.official === true,
      publishedAt: vacancy.publishedAt instanceof Date ? vacancy.publishedAt.toISOString() : null,
      expiresAt: vacancy.expiresAt instanceof Date ? vacancy.expiresAt.toISOString() : null,
      applicationsCount: counts[index] || 0
    }))
  }, { headers: NO_STORE });
}
