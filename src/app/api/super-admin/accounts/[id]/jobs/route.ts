import { NextResponse } from "next/server";
import { ObjectId } from "mongodb";
import { getCurrentSuperAdmin } from "@/lib/super-admin-auth";
import { getDatabase } from "@/lib/mongodb";
import { readJsonObjectLimited } from "@/lib/limited-json";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";
const NO_STORE = { "Cache-Control": "no-store, private" };
const REASON_MIN_LENGTH = 10;
const REASON_MAX_LENGTH = 500;
const PAGE_SIZE_DEFAULT = 25;
const PAGE_SIZE_MAX = 100;

export async function POST(request: Request, context: { params: Promise<{ id: string }> }) {
  const admin = await getCurrentSuperAdmin({ requireRecentMfa: true });
  if (!admin) return NextResponse.json({ error: "Super Admin access with recent MFA is required." }, { status: 403, headers: NO_STORE });
  const { id: idText } = await context.params;
  if (!ObjectId.isValid(idText)) return NextResponse.json({ error: "Provide a valid account record ID." }, { status: 400, headers: NO_STORE });
  const parsed = await readJsonObjectLimited(request, 8 * 1024);
  if (parsed.kind !== "ok") return NextResponse.json({ error: "Provide an access reason and pagination options." }, { status: parsed.kind === "too_large" ? 413 : 400, headers: NO_STORE });
  const reason = typeof parsed.value.reason === "string" ? parsed.value.reason.trim().slice(0, REASON_MAX_LENGTH) : "";
  const page = parsed.value.page === undefined ? 1 : Number(parsed.value.page);
  const pageSize = parsed.value.pageSize === undefined ? PAGE_SIZE_DEFAULT : Number(parsed.value.pageSize);
  if (reason.length < REASON_MIN_LENGTH) return NextResponse.json({ error: "Provide a clear access reason of at least 10 characters." }, { status: 400, headers: NO_STORE });
  if (!Number.isSafeInteger(page) || page < 1 || page > 10000 || !Number.isSafeInteger(pageSize) || pageSize < 1 || pageSize > PAGE_SIZE_MAX) {
    return NextResponse.json({ error: "Invalid pagination." }, { status: 400, headers: NO_STORE });
  }

  const accountId = new ObjectId(idText);
  const db = await getDatabase();
  try {
    await db.collection("admin_private_record_access_log").insertOne({
      actorId: admin._id,
      actorType: "super_admin",
      action: "private_record_access_attempt",
      recordType: "jobs_careers_drafts",
      targetUserId: accountId,
      reason,
      page,
      pageSize,
      outcome: "authorized",
      createdAt: new Date()
    });
  } catch {
    return NextResponse.json({ error: "Private-record access logging is unavailable; no draft content was read or returned." }, { status: 503, headers: NO_STORE });
  }
  const account = await db.collection("users").findOne({ _id: accountId }, { projection: { _id: 1, firstName: 1, surname: 1, email: 1, phone: 1 } });
  if (!account) return NextResponse.json({ error: "Account not found." }, { status: 404, headers: NO_STORE });
  const drafts = await db.collection("job_drafts")
    .find({ ownerId: accountId, status: "draft" })
    .sort({ updatedAt: -1, _id: -1 })
    .skip((page - 1) * pageSize)
    .limit(pageSize + 1)
    .toArray();
  const hasMore = drafts.length > pageSize;
  const items = drafts.slice(0, pageSize);
  const totalItems = await db.collection("job_drafts").countDocuments({ ownerId: accountId, status: "draft" });
  const earliest = await db.collection("job_drafts").find({ ownerId: accountId }, { projection: { createdAt: 1 } }).sort({ createdAt: 1, _id: 1 }).limit(1).next();

  // The same audited request also captures retained profile/listing/application
  // state so administrators do not mistake the draft table for full account history.
  const [activeProfile, vacancies, applications, submittedApplications, receivedApplications, cvFiles] = await Promise.all([
    db.collection("job_seeker_profiles").findOne({ ownerId: accountId }, {
      projection: { ownerId: 0, paymentReference: 0, authorizationCode: 0, customerEmail: 0 }
    }),
    db.collection("job_vacancies").find({ ownerId: accountId }, {
      projection: { authorizationCode: 0, customerEmail: 0, paymentReference: 0 }
    }).sort({ createdAt: -1, _id: -1 }).limit(25).toArray(),
    db.collection("job_applications").find({
      $or: [{ applicantId: accountId }, { vacancyOwnerId: accountId }]
    }).sort({ createdAt: -1, _id: -1 }).limit(25).toArray(),
    db.collection("job_applications").countDocuments({ applicantId: accountId }),
    db.collection("job_applications").countDocuments({ vacancyOwnerId: accountId }),
    db.collection("job_cv_files").find({ ownerId: accountId }, { projection: { storageKey: 0 } })
      .sort({ createdAt: -1, _id: -1 }).limit(50).toArray()
  ]);

  return NextResponse.json({
    account: { id: idText, name: [account.firstName, account.surname].filter(Boolean).join(" ") || "Unnamed account", email: account.email || null, phone: account.phone || null },
    source: "job_drafts",
    activeProfile: activeProfile ? {
      id: activeProfile._id.toString(),
      status: String(activeProfile.status || "unknown"),
      paymentStatus: String(activeProfile.paymentStatus || "unknown"),
      discoverable: activeProfile.discoverable === true,
      autoRenewEnabled: activeProfile.autoRenewEnabled === true,
      expiresAt: activeProfile.expiresAt instanceof Date ? activeProfile.expiresAt.toISOString() : null,
      content: activeProfile.profile && typeof activeProfile.profile === "object" ? activeProfile.profile : {}
    } : null,
    cvFiles: cvFiles.map(item => ({
      id: item._id.toString(),
      filename: String(item.originalFilename || "CV file"),
      contentType: String(item.contentType || "application/octet-stream"),
      size: Number(item.size || 0),
      createdAt: item.createdAt instanceof Date ? item.createdAt.toISOString() : null,
      deleted: Boolean(item.deletedAt)
    })),
    vacancies: vacancies.map(item => ({
      id: item._id.toString(), title: String(item.title || "Untitled vacancy"),
      status: String(item.status || "unknown"), paymentStatus: String(item.paymentStatus || "unknown"),
      official: item.official === true, expiresAt: item.expiresAt instanceof Date ? item.expiresAt.toISOString() : null
    })),
    applications: applications.map(item => ({
      id: item._id.toString(),
      vacancyId: item.vacancyId instanceof ObjectId ? item.vacancyId.toString() : null,
      vacancyOwnerId: item.vacancyOwnerId instanceof ObjectId ? item.vacancyOwnerId.toString() : null,
      applicantId: item.applicantId instanceof ObjectId ? item.applicantId.toString() : null,
      coverLetter: String(item.coverLetter || ""),
      applicantContact: item.applicantContact && typeof item.applicantContact === "object" ? item.applicantContact : {},
      applicantProfile: item.applicantProfile && typeof item.applicantProfile === "object" ? {
        ...item.applicantProfile,
        cvFileId: item.applicantProfile.cvFileId instanceof ObjectId ? item.applicantProfile.cvFileId.toString() : null
      } : {},
      status: String(item.status || "submitted"),
      statusHistory: Array.isArray(item.statusHistory) ? item.statusHistory.map((event: unknown) => {
        const record = event && typeof event === "object" ? event as Record<string, unknown> : {};
        return {
          status: String(record.status || "unknown"),
          actorId: record.actorId instanceof ObjectId ? record.actorId.toString() : null,
          at: record.at instanceof Date ? record.at.toISOString() : null
        };
      }) : [],
      createdAt: item.createdAt instanceof Date ? item.createdAt.toISOString() : null,
      updatedAt: item.updatedAt instanceof Date ? item.updatedAt.toISOString() : null
    })),
    activitySummary: { submittedApplications, receivedApplications, retainedVacancies: vacancies.length },
    coverage: {
      status: "partial",
      earliestAvailableAt: earliest?.createdAt instanceof Date ? earliest.createdAt.toISOString() : null,
      note: "Shows retained drafts stored from this release onward. Deleted drafts, previous field versions and CV/portfolio file contents are not available through this endpoint."
    },
    items: items.map(item => {
      const source = item.content && typeof item.content === "object" ? item.content as Record<string, unknown> : {};
      const safeContent = { ...source };
      delete safeContent.cvFileKey;
      return {
        id: item._id.toString(),
        type: String(item.type || "unknown"),
        status: String(item.status || "draft"),
        paymentStatus: String(item.paymentStatus || "unpaid"),
        version: Number(item.version || 1),
        content: safeContent,
        hasCvReference: typeof source.cvFileId === "string" && Boolean(source.cvFileId),
        createdAt: item.createdAt instanceof Date ? item.createdAt.toISOString() : null,
        updatedAt: item.updatedAt instanceof Date ? item.updatedAt.toISOString() : null
      };
    }),
    pagination: { page, pageSize, totalItems, totalPages: Math.ceil(totalItems / pageSize), hasMore }
  }, { headers: NO_STORE });
}
