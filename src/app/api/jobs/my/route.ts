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
