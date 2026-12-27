import { NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth";
import { getDatabase } from "@/lib/mongodb";
import { readJsonObjectLimited } from "@/lib/limited-json";

export const dynamic = "force-dynamic";
const NO_STORE = { "Cache-Control": "no-store, private" };

export async function GET() {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "Sign in to manage automatic renewal." }, { status: 401, headers: NO_STORE });
  const db = await getDatabase();
  const now = new Date();
  const [profile, vacancies] = await Promise.all([
    db.collection("job_seeker_profiles").findOne({
      ownerId: user._id, status: "active", paymentStatus: "verified", expiresAt: { $gt: now }
    }, { projection: { autoRenewEnabled: 1, autoRenewStatus: 1, expiresAt: 1 } }),
    db.collection("job_vacancies").find({
      ownerId: user._id, status: "published", paymentStatus: "verified", expiresAt: { $gt: now }
    }, { projection: { autoRenewEnabled: 1, autoRenewStatus: 1, expiresAt: 1 } }).toArray()
  ]);
  return NextResponse.json({
    profile: profile ? { exists: true, enabled: profile.autoRenewEnabled === true, status: profile.autoRenewStatus || "manual", expiresAt: profile.expiresAt instanceof Date ? profile.expiresAt.toISOString() : null } : { exists: false, enabled: false, status: "none", expiresAt: null },
    vacancies: {
      count: vacancies.length,
      enabledCount: vacancies.filter(item => item.autoRenewEnabled === true).length,
      expiresAt: vacancies.filter(item => item.autoRenewEnabled === true && item.expiresAt instanceof Date).sort((a, b) => a.expiresAt.getTime() - b.expiresAt.getTime())[0]?.expiresAt?.toISOString() || null
    }
  }, { headers: NO_STORE });
}

export async function PATCH(request: Request) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "Sign in to manage automatic renewal." }, { status: 401, headers: NO_STORE });
  const parsed = await readJsonObjectLimited(request, 4 * 1024);
  if (parsed.kind !== "ok") return NextResponse.json({ error: "Provide a valid renewal preference." }, { status: parsed.kind === "too_large" ? 413 : 400, headers: NO_STORE });
  if (parsed.value.enabled !== false) {
    return NextResponse.json({ error: "To enable automatic renewal, opt in during checkout and complete a Paystack payment method that supports reusable authorisation." }, { status: 409, headers: NO_STORE });
  }
  const db = await getDatabase();
  const now = new Date();
  const [profileResult, vacancyResult] = await Promise.all([
    db.collection("job_seeker_profiles").updateMany(
      { ownerId: user._id, status: "active", autoRenewEnabled: true },
      { $set: { autoRenewEnabled: false, autoRenewStatus: "disabled", autoRenewDisabledAt: now, updatedAt: now }, $unset: { authorizationCode: "", customerEmail: "" } }
    ),
    db.collection("job_vacancies").updateMany(
      { ownerId: user._id, status: "published", autoRenewEnabled: true },
      { $set: { autoRenewEnabled: false, autoRenewStatus: "disabled", autoRenewDisabledAt: now, updatedAt: now }, $unset: { authorizationCode: "", customerEmail: "" } }
    )
  ]);
  // Remove stored reusable authorization from completed historical payment records.
  // Pending renewal records keep their token only until their already-started attempt is reconciled.
  await db.collection("job_careers_payments").updateMany(
    { userId: user._id, status: "verified", autoRenewEnabled: true },
    { $set: { autoRenewEnabled: false, autoRenewStatus: "disabled", updatedAt: now }, $unset: { authorizationCode: "", customerEmail: "" } }
  );
  await db.collection("job_careers_user_events").insertOne({
    userId: user._id, action: "automatic_renewal_disabled",
    profilesUpdated: profileResult.modifiedCount, vacanciesUpdated: vacancyResult.modifiedCount, createdAt: now
  });
  return NextResponse.json({
    ok: true, enabled: false,
    profilesUpdated: profileResult.modifiedCount,
    vacanciesUpdated: vacancyResult.modifiedCount,
    note: "Future automatic renewal has been disabled. A payment attempt already sent to Paystack may still complete; no further attempts will be initiated."
  }, { headers: NO_STORE });
}
