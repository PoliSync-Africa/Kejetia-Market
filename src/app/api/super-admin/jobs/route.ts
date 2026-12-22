import { NextResponse } from "next/server";
import { ObjectId } from "mongodb";
import { getCurrentSuperAdmin } from "@/lib/super-admin-auth";
import { getDatabase, getMongoClient } from "@/lib/mongodb";
import { readJsonObjectLimited } from "@/lib/limited-json";
import { normalizeJobDraft } from "@/lib/jobs-careers-rules.mjs";

export const dynamic = "force-dynamic";
const NO_STORE = { "Cache-Control": "no-store, private" };
const REASON_MIN_LENGTH = 10;

function validHttpsUrl(value: string) { try { const parsed = new URL(value); return parsed.protocol === "https:" && Boolean(parsed.hostname) && !parsed.username && !parsed.password; } catch { return false; } }
function validEmail(value: string) { const at = value.indexOf("@"); return at > 0 && at === value.lastIndexOf("@") && value.slice(at + 1).includes(".") && !value.includes(" "); }
function validPhone(value: string) { const allowed = new Set("0123456789+(). -"); const trimmed = value.trim(); const digits = [...trimmed].filter(char => char >= "0" && char <= "9").length; return trimmed.length >= 7 && trimmed.length <= 30 && digits >= 7 && digits <= 20 && [...trimmed].every(char => allowed.has(char)); }
function validApplicationMethods(content: Record<string, unknown>) {
  const methods = Array.isArray(content.applicationMethods) ? content.applicationMethods : [];
  const hasDirect = methods.includes("direct") && content.showApplicationContact === true && (Boolean(String(content.applicationEmail || "").trim()) || Boolean(String(content.applicationPhone || "").trim()));
  const hasExternal = methods.includes("external") && typeof content.applicationUrl === "string" && validHttpsUrl(content.applicationUrl);
  if (content.showApplicationContact === true && methods.includes("direct")) {
    const email = String(content.applicationEmail || "").trim(); const phone = String(content.applicationPhone || "").trim();
    if ((email && !validEmail(email)) || (phone && !validPhone(phone))) return false;
  }
  return methods.includes("kejetia") || hasExternal || hasDirect;
}

export async function GET() {
  const admin = await getCurrentSuperAdmin({ requireRecentMfa: true });
  if (!admin) return NextResponse.json({ error: "Super Admin access with recent MFA is required." }, { status: 403, headers: NO_STORE });
  const db = await getDatabase();
  const items = await db.collection("job_vacancies").find(
    { isOfficial: true, status: { $in: ["under_review", "published", "paused", "closed", "expired", "rejected"] } },
    { projection: { ownerId: 0, paymentReference: 0, contactPreferences: 0 } }
  ).sort({ updatedAt: -1, _id: -1 }).limit(100).toArray();
  try {
    await db.collection("admin_audit_log").insertOne({ actorId: admin._id, actorType: "super_admin", action: "official_job_queue_viewed", targetType: "job_vacancy", resultCount: items.length, createdAt: new Date() });
  } catch {
    return NextResponse.json({ error: "Audit logging is unavailable; official vacancy records were not returned." }, { status: 503, headers: NO_STORE });
  }
  return NextResponse.json({ items: items.map(item => ({ ...item, id: item._id.toString(), _id: undefined, ownerId: undefined })) }, { headers: NO_STORE });
}

export async function POST(request: Request) {
  const admin = await getCurrentSuperAdmin({ requireRecentMfa: true });
  if (!admin) return NextResponse.json({ error: "Super Admin access with recent MFA is required." }, { status: 403, headers: NO_STORE });
  const parsed = await readJsonObjectLimited(request, 32 * 1024);
  if (parsed.kind !== "ok") return NextResponse.json({ error: "Provide official vacancy details and a reason." }, { status: parsed.kind === "too_large" ? 413 : 400, headers: NO_STORE });
  const reason = typeof parsed.value.reason === "string" ? parsed.value.reason.trim().slice(0, 500) : "";
  if (reason.length < REASON_MIN_LENGTH) return NextResponse.json({ error: "Provide a reason of at least 10 characters." }, { status: 400, headers: NO_STORE });
  const normalized = normalizeJobDraft(parsed.value.content, "vacancy");
  if (!normalized.ok) return NextResponse.json({ error: normalized.error }, { status: 400, headers: NO_STORE });
  const content = normalized.value as Record<string, unknown>;
  if (typeof content.title !== "string" || content.title.length < 3 || typeof content.description !== "string" || content.description.length < 20 || !validApplicationMethods(content)) {
    return NextResponse.json({ error: "Official vacancies must have a title, substantive description and working application method." }, { status: 400, headers: NO_STORE });
  }
  const salaryDisclosure = String(content.salaryDisclosure || "not_disclosed");
  const salaryMin = typeof content.salaryMin === "number" ? content.salaryMin : null;
  const salaryMax = typeof content.salaryMax === "number" ? content.salaryMax : null;
  if (salaryDisclosure === "range" && (salaryMin === null || salaryMax === null || salaryMin < 0 || salaryMax < salaryMin)) return NextResponse.json({ error: "Provide a valid salary range." }, { status: 400, headers: NO_STORE });
  if (salaryDisclosure === "exact" && (salaryMin === null || salaryMin < 0)) return NextResponse.json({ error: "Provide a valid exact salary." }, { status: 400, headers: NO_STORE });
  if (typeof content.deadline === "string" && content.deadline) {
    const deadline = new Date(content.deadline + "T23:59:59.999Z");
    if (!Number.isFinite(deadline.getTime()) || deadline.toISOString().slice(0, 10) !== content.deadline || deadline <= new Date()) return NextResponse.json({ error: "The application deadline must be in the future." }, { status: 400, headers: NO_STORE });
  }
  const officialIdText = process.env.KEJETIA_OFFICIAL_EMPLOYER_USER_ID || "";
  if (!ObjectId.isValid(officialIdText)) return NextResponse.json({ error: "Configure KEJETIA_OFFICIAL_EMPLOYER_USER_ID before creating fee-exempt official vacancies." }, { status: 503, headers: NO_STORE });
  const officialOwnerId = new ObjectId(officialIdText);
  const db = await getDatabase();
  const officialOwner = await db.collection("users").findOne({ _id: officialOwnerId }, { projection: { _id: 1 } });
  if (!officialOwner) return NextResponse.json({ error: "The configured official Kejetia employer account does not exist." }, { status: 503, headers: NO_STORE });
  const now = new Date();
  const document = {
    ownerId: officialOwnerId,
    createdByAdminId: admin._id,
    isOfficial: true,
    title: content.title,
    employerName: "Kejetia Online Mall",
    employerDescription: typeof content.employerDescription === "string" ? content.employerDescription : "",
    location: typeof content.location === "string" ? content.location : "Ghana",
    workplaceArrangement: typeof content.workplaceArrangement === "string" ? content.workplaceArrangement : "on-site",
    employmentType: typeof content.employmentType === "string" ? content.employmentType : "full-time",
    description: content.description,
    duties: typeof content.duties === "string" ? content.duties : "",
    skills: Array.isArray(content.skills) ? content.skills : [],
    qualifications: typeof content.qualifications === "string" ? content.qualifications : "",
    experience: typeof content.experience === "string" ? content.experience : "",
    salaryDisclosure,
    ...(salaryDisclosure !== "not_disclosed" && salaryMin !== null ? { salaryMin } : {}),
    ...(salaryDisclosure === "range" && salaryMax !== null ? { salaryMax } : {}),
    benefits: typeof content.benefits === "string" ? content.benefits : "",
    hours: typeof content.hours === "string" ? content.hours : "",
    contractType: typeof content.contractType === "string" ? content.contractType : "",
    ...(typeof content.deadline === "string" && content.deadline ? { deadline: new Date(content.deadline + "T23:59:59.999Z") } : {}),
    applicationMethods: Array.isArray(content.applicationMethods) ? content.applicationMethods : ["kejetia"],
    contactExposure: content.showApplicationContact === true,
    applicationEmail: content.showApplicationContact === true && typeof content.applicationEmail === "string" ? content.applicationEmail : "",
    applicationPhone: content.showApplicationContact === true && typeof content.applicationPhone === "string" ? content.applicationPhone : "",
    applicationUrl: typeof content.applicationUrl === "string" && validHttpsUrl(content.applicationUrl) ? content.applicationUrl : "",
    status: "under_review",
    paymentStatus: "exempt",
    createdAt: now,
    updatedAt: now
  };
  const client = await getMongoClient();
  const session = client.startSession();
  let id: ObjectId | null = null;
  try {
    await session.withTransaction(async () => {
      const inserted = await db.collection("job_vacancies").insertOne(document, { session });
      id = inserted.insertedId;
      await db.collection("admin_audit_log").insertOne({
        actorId: admin._id, actorType: "super_admin", action: "official_job_vacancy_created",
        targetType: "job_vacancy", targetId: inserted.insertedId, reason, outcome: "under_review", createdAt: new Date()
      }, { session });
    });
  } finally { await session.endSession(); }
  return NextResponse.json({ ok: true, id: id?.toString(), status: "under_review", paymentStatus: "exempt", message: "Official vacancy created for review. Fee exemption does not bypass moderation." }, { status: 201, headers: NO_STORE });
}
