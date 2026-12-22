import { NextResponse } from "next/server";
import { ObjectId } from "mongodb";
import { getCurrentSuperAdmin } from "@/lib/super-admin-auth";
import { getDatabase, getMongoClient } from "@/lib/mongodb";
import { readJsonObjectLimited } from "@/lib/limited-json";
import { JOBS_CAREERS_PRICING } from "@/lib/jobs-careers-rules.mjs";

export const dynamic = "force-dynamic";
const NO_STORE = { "Cache-Control": "no-store, private" };
const MAX_REASON = 500;
const MAX_PAGE_SIZE = 100;

function clean(value: unknown, max: number) {
  return typeof value === "string" ? value.trim().slice(0, max) : "";
}

function applicationConfig(value: unknown) {
  const methods = Array.isArray(value) ? [...new Set(value.filter(item => ["kejetia", "direct", "external"].includes(String(item))))] : [];
  return methods;
}

export async function GET(request: Request) {
  const admin = await getCurrentSuperAdmin({ requireRecentMfa: true });
  if (!admin) return NextResponse.json({ error: "Super Admin access with recent MFA is required." }, { status: 403, headers: NO_STORE });
  const params = new URL(request.url).searchParams;
  const page = Number(params.get("page") || 1);
  const pageSize = Number(params.get("pageSize") || 25);
  const q = clean(params.get("q"), 100);
  if (!Number.isSafeInteger(page) || page < 1 || page > 10000 || !Number.isSafeInteger(pageSize) || pageSize < 1 || pageSize > MAX_PAGE_SIZE) {
    return NextResponse.json({ error: "Invalid pagination." }, { status: 400, headers: NO_STORE });
  }
  const db = await getDatabase();
  try {
    await db.collection("admin_private_record_access_log").insertOne({
      actorId: admin._id, actorType: "super_admin", action: "jobs_careers_listed",
      recordType: "jobs_careers", queryProvided: Boolean(q), page, pageSize,
      reason: "Jobs & Careers administration list", outcome: "authorized", createdAt: new Date()
    });
  } catch {
    return NextResponse.json({ error: "Administrative access could not be audited; no job records were returned." }, { status: 503, headers: NO_STORE });
  }
  const filter: Record<string, unknown> = {};
  if (q) {
    const escaped = q.replace(/[.*+?^$\u007b\u007d()|[\]\\]/g, "\\$&");
    const pattern = new RegExp(escaped, "i");
    filter.$or = [{ title: pattern }, { employerName: pattern }, { location: pattern }, { ownerId: ObjectId.isValid(q) ? new ObjectId(q) : null }];
  }
  const vacancies = db.collection("job_vacancies");
  const [total, items] = await Promise.all([
    vacancies.countDocuments(filter),
    vacancies.find(filter, { projection: { paymentReference: 0, privateNotes: 0, applicantIds: 0 } })
      .sort({ createdAt: -1, _id: -1 }).skip((page - 1) * pageSize).limit(pageSize).toArray()
  ]);
  return NextResponse.json({
    items: items.map(item => ({
      id: item._id.toString(), title: item.title, employerName: item.employerName || null,
      location: item.location || null, status: item.status || "unknown",
      paymentStatus: item.paymentStatus || "unknown", official: item.official === true,
      publishedAt: item.publishedAt instanceof Date ? item.publishedAt.toISOString() : null,
      expiresAt: item.expiresAt instanceof Date ? item.expiresAt.toISOString() : null,
      ownerId: item.ownerId instanceof ObjectId ? item.ownerId.toString() : null
    })),
    pagination: { page, pageSize, total, totalPages: Math.ceil(total / pageSize) }
  }, { headers: NO_STORE });
}

export async function POST(request: Request) {
  const admin = await getCurrentSuperAdmin({ requireRecentMfa: true });
  if (!admin) return NextResponse.json({ error: "Super Admin access with recent MFA is required." }, { status: 403, headers: NO_STORE });
  const parsed = await readJsonObjectLimited(request, 24 * 1024);
  if (parsed.kind !== "ok") return NextResponse.json({ error: "Provide valid official vacancy details." }, { status: parsed.kind === "too_large" ? 413 : 400, headers: NO_STORE });
  const body = parsed.value;
  const reason = clean(body.reason, MAX_REASON);
  const title = clean(body.title, 160);
  const location = clean(body.location, 100);
  const description = clean(body.description, 12000);
  const methods = applicationConfig(body.applicationMethods);
  const applicationEmail = clean(body.applicationEmail, 254);
  const applicationPhone = clean(body.applicationPhone, 40);
  const applicationUrl = clean(body.applicationUrl, 1000);
  const employmentType = clean(body.employmentType, 40);
  const workplaceArrangement = clean(body.workplaceArrangement, 40);
  if (reason.length < 10) return NextResponse.json({ error: "Provide a reason of at least 10 characters for the official Kejetia vacancy." }, { status: 400, headers: NO_STORE });
  if (title.length < 3 || description.length < 20) return NextResponse.json({ error: "Provide a job title and description of at least 20 characters." }, { status: 400, headers: NO_STORE });
  if (!methods.length) return NextResponse.json({ error: "Choose at least one application method." }, { status: 400, headers: NO_STORE });
  if (methods.includes("direct") && !(/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(applicationEmail) || applicationPhone.length >= 7)) {
    return NextResponse.json({ error: "Direct applications require a valid email address or phone number." }, { status: 400, headers: NO_STORE });
  }
  if (methods.includes("external")) {
    let secure = false;
    try { secure = new URL(applicationUrl).protocol === "https:"; } catch { secure = false; }
    if (!secure) return NextResponse.json({ error: "External applications require a valid HTTPS URL." }, { status: 400, headers: NO_STORE });
  }
  if (!["full-time", "part-time", "contract", "temporary", "internship", "volunteer"].includes(employmentType)) {
    return NextResponse.json({ error: "Choose a supported employment type." }, { status: 400, headers: NO_STORE });
  }
  if (!["on-site", "hybrid", "remote"].includes(workplaceArrangement)) {
    return NextResponse.json({ error: "Choose a supported workplace arrangement." }, { status: 400, headers: NO_STORE });
  }

  const db = await getDatabase();
  const client = await getMongoClient();
  const session = client.startSession();
  const now = new Date();
  const expiresAt = new Date(now.getTime() + JOBS_CAREERS_PRICING.validityDays * 24 * 60 * 60 * 1000);
  let vacancyId: ObjectId | null = null;
  try {
    await session.withTransaction(async () => {
      const inserted = await db.collection("job_vacancies").insertOne({
        ownerId: admin._id,
        ownerType: "super_admin",
        createdBySuperAdminId: admin._id,
        official: true,
        title,
        employerName: "Kejetia Online Mall",
        location,
        employmentType,
        workplaceArrangement,
        description,
        applicationMethods: methods,
        applicationEmail: methods.includes("direct") ? applicationEmail : "",
        applicationPhone: methods.includes("direct") ? applicationPhone : "",
        applicationUrl: methods.includes("external") ? applicationUrl : "",
        status: "published",
        paymentStatus: "verified",
        paymentReference: null,
        officialFeeExempt: true,
        activatedAt: now,
        publishedAt: now,
        expiresAt,
        createdAt: now,
        updatedAt: now
      }, { session });
      vacancyId = inserted.insertedId;
      await db.collection("admin_private_record_access_log").insertOne({
        actorId: admin._id, actorType: "super_admin", action: "official_vacancy_created",
        recordType: "job_vacancy", recordId: inserted.insertedId,
        reason, outcome: "success", createdAt: now
      }, { session });
    });
  } catch {
    return NextResponse.json({ error: "The official vacancy could not be created and audited. No unlogged vacancy was published." }, { status: 503, headers: NO_STORE });
  } finally { await session.endSession(); }
  return NextResponse.json({ ok: true, vacancyId: vacancyId?.toString(), officialFeeExempt: true, expiresAt: expiresAt.toISOString() }, { status: 201, headers: NO_STORE });
}
