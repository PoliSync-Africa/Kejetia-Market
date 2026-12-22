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
  const account = await db.collection("users").findOne({ _id: accountId }, { projection: { _id: 1, firstName: 1, surname: 1, email: 1, phone: 1 } });
  if (!account) return NextResponse.json({ error: "Account not found." }, { status: 404, headers: NO_STORE });

  const drafts = await db.collection("job_drafts")
    .find({ ownerId: accountId })
    .sort({ updatedAt: -1, _id: -1 })
    .skip((page - 1) * pageSize)
    .limit(pageSize + 1)
    .toArray();
  const hasMore = drafts.length > pageSize;
  const items = drafts.slice(0, pageSize);
  const totalItems = await db.collection("job_drafts").countDocuments({ ownerId: accountId });
  const earliest = await db.collection("job_drafts").find({ ownerId: accountId }, { projection: { createdAt: 1 } }).sort({ createdAt: 1, _id: 1 }).limit(1).next();

  const [applications, cvFiles, applicationTotal, cvFileTotal] = await Promise.all([
    db.collection("job_applications").find(
      { $or: [{ applicantId: accountId }, { employerId: accountId }] },
      { projection: { vacancyId: 1, applicantId: 1, employerId: 1, cvFileId: 1, coverLetter: 1, status: 1, statusHistory: 1, createdAt: 1, updatedAt: 1 } }
    ).sort({ updatedAt: -1, _id: -1 }).limit(100).toArray(),
    db.collection("job_cv_files").find(
      { ownerId: accountId },
      { projection: { objectKey: 0, ownerId: 0 } }
    ).sort({ createdAt: -1, _id: -1 }).limit(100).toArray(),
    db.collection("job_applications").countDocuments({ $or: [{ applicantId: accountId }, { employerId: accountId }] }),
    db.collection("job_cv_files").countDocuments({ ownerId: accountId })
  ]);

  try {
    await db.collection("admin_private_record_access_log").insertOne({
      actorId: admin._id,
      actorType: "super_admin",
      action: "private_record_viewed",
      recordType: "jobs_careers_private_records",
      targetUserId: accountId,
      reason,
      page,
      pageSize,
      resultCount: items.length + applications.length + cvFiles.length,
      outcome: "success",
      createdAt: new Date()
    });
  } catch {
    return NextResponse.json({ error: "Private-record access logging is unavailable; no draft content was returned." }, { status: 503, headers: NO_STORE });
  }

  return NextResponse.json({
    account: { id: idText, name: [account.firstName, account.surname].filter(Boolean).join(" ") || "Unnamed account", email: account.email || null, phone: account.phone || null },
    source: "job_drafts",
    coverage: {
      status: "partial",
      earliestAvailableAt: earliest?.createdAt instanceof Date ? earliest.createdAt.toISOString() : null,
      note: "Shows retained drafts, applications and CV metadata stored from this release onward. CV file bytes remain in private object storage and require the dedicated audited file-access workflow; deleted records and previous field versions are not reconstructed."
    },
    items: items.map(item => {
      const source = item.content && typeof item.content === "object" ? item.content as Record<string, unknown> : {};
      const { cvFileKey: _legacyPrivateFileKey, cvFileId: _privateCvFileId, ...safeContent } = source;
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
    applications: applications.map(item => ({
      id: item._id.toString(),
      vacancyId: item.vacancyId instanceof ObjectId ? item.vacancyId.toString() : null,
      applicantId: item.applicantId instanceof ObjectId ? item.applicantId.toString() : null,
      employerId: item.employerId instanceof ObjectId ? item.employerId.toString() : null,
      cvFileId: item.cvFileId instanceof ObjectId ? item.cvFileId.toString() : null,
      coverLetter: String(item.coverLetter || ""),
      status: String(item.status || "submitted"),
      statusHistory: Array.isArray(item.statusHistory) ? item.statusHistory.slice(-20).map((entry: Record<string, unknown>) => ({
        status: String(entry.status || ""),
        createdAt: entry.createdAt instanceof Date ? entry.createdAt.toISOString() : null
      })) : [],
      createdAt: item.createdAt instanceof Date ? item.createdAt.toISOString() : null,
      updatedAt: item.updatedAt instanceof Date ? item.updatedAt.toISOString() : null
    })),
    cvFiles: cvFiles.map(file => ({
      id: file._id.toString(),
      fileName: String(file.fileName || "candidate-cv"),
      contentType: String(file.contentType || ""),
      sizeBytes: Number(file.sizeBytes || 0),
      status: String(file.status || ""),
      createdAt: file.createdAt instanceof Date ? file.createdAt.toISOString() : null
    })),
    recordTotals: { drafts: totalItems, applications: applicationTotal, cvFiles: cvFileTotal },
    pagination: { page, pageSize, totalItems, totalPages: Math.ceil(totalItems / pageSize), hasMore }
  }, { headers: NO_STORE });
}
