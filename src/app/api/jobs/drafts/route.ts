import { NextResponse } from "next/server";
import { ObjectId } from "mongodb";
import { getCurrentUser } from "@/lib/auth";
import { getDatabase } from "@/lib/mongodb";
import { readJsonObjectLimited } from "@/lib/limited-json";
import { normalizeJobDraft } from "@/lib/jobs-careers-rules.mjs";

export const dynamic = "force-dynamic";
const NO_STORE = { "Cache-Control": "no-store, private" };
const MAX_BODY_BYTES = 64 * 1024;
const MAX_DRAFTS_PER_USER = 100;

let indexesPromise: Promise<void> | null = null;
async function ensureIndexes(db: Awaited<ReturnType<typeof getDatabase>>) {
  if (!indexesPromise) {
    indexesPromise = Promise.all([
      db.collection("job_drafts").createIndex({ ownerId: 1, updatedAt: -1, _id: -1 }, { name: "job_drafts_owner_updated" }),
      db.collection("job_drafts").createIndex({ ownerId: 1, clientRequestId: 1 }, { unique: true, partialFilterExpression: { clientRequestId: { $type: "string" } }, name: "job_drafts_owner_request" })
    ]).then(() => undefined).catch(error => { indexesPromise = null; throw error; });
  }
  await indexesPromise;
}

function publicDraft(row: Record<string, unknown>) {
  return {
    id: String(row._id),
    type: row.type,
    content: row.content,
    version: row.version,
    lastSavedAt: row.updatedAt,
    createdAt: row.createdAt,
    status: "draft",
    paymentStatus: "unpaid"
  };
}

export async function GET() {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "Sign in to view your private Jobs & Careers drafts." }, { status: 401, headers: NO_STORE });
  const db = await getDatabase();
  await ensureIndexes(db);
  const rows = await db.collection("job_drafts")
    .find({ ownerId: user._id, status: "draft" }, { projection: { ownerId: 0, clientRequestId: 0 } })
    .sort({ updatedAt: -1, _id: -1 }).limit(MAX_DRAFTS_PER_USER).toArray();
  return NextResponse.json({ items: rows.map(row => publicDraft(row as Record<string, unknown>)), limit: MAX_DRAFTS_PER_USER }, { headers: NO_STORE });
}

export async function POST(request: Request) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "Sign in to save a private draft." }, { status: 401, headers: NO_STORE });
  const parsed = await readJsonObjectLimited(request, MAX_BODY_BYTES);
  if (parsed.kind !== "ok") return NextResponse.json({ error: parsed.kind === "too_large" ? "Draft is too large." : "Provide valid draft details." }, { status: parsed.kind === "too_large" ? 413 : 400, headers: NO_STORE });
  const kind = parsed.value.type;
  const normalized = normalizeJobDraft(parsed.value.content, String(kind || ""));
  if (!normalized.ok) return NextResponse.json({ error: normalized.error }, { status: 400, headers: NO_STORE });
  if (kind === "seeker_profile" && normalized.value.cvFileId) {
    const fileId = String(normalized.value.cvFileId);
    if (!ObjectId.isValid(fileId) || !await (await getDatabase()).collection("job_cv_files").findOne({ _id: new ObjectId(fileId), ownerId: user._id, status: "active" }, { projection: { _id: 1 } })) {
      return NextResponse.json({ error: "Choose a CV file uploaded to your own Kejetia account." }, { status: 400, headers: NO_STORE });
    }
  }
  const clientRequestId = typeof parsed.value.clientRequestId === "string" && /^[a-f0-9-]{16,64}$/i.test(parsed.value.clientRequestId)
    ? parsed.value.clientRequestId : null;
  const db = await getDatabase();
  await ensureIndexes(db);
  const drafts = db.collection("job_drafts");
  if (clientRequestId) {
    const existing = await drafts.findOne({ ownerId: user._id, clientRequestId });
    if (existing) return NextResponse.json({ item: publicDraft(existing as Record<string, unknown>), reused: true }, { headers: NO_STORE });
  }
  const count = await drafts.countDocuments({ ownerId: user._id, status: "draft" });
  if (count >= MAX_DRAFTS_PER_USER) return NextResponse.json({ error: "You have reached the 100-draft limit. Delete an old draft to continue." }, { status: 409, headers: NO_STORE });
  const now = new Date();
  const document = {
    ownerId: user._id,
    type: kind,
    content: normalized.value,
    status: "draft",
    paymentStatus: "unpaid",
    version: 1,
    ...(clientRequestId ? { clientRequestId } : {}),
    createdAt: now,
    updatedAt: now
  };
  try {
    const result = await drafts.insertOne(document);
    return NextResponse.json({ item: publicDraft({ ...document, _id: result.insertedId }), reused: false }, { status: 201, headers: NO_STORE });
  } catch (error) {
    if (clientRequestId && error && typeof error === "object" && "code" in error && error.code === 11000) {
      const existing = await drafts.findOne({ ownerId: user._id, clientRequestId });
      if (existing) return NextResponse.json({ item: publicDraft(existing as Record<string, unknown>), reused: true }, { headers: NO_STORE });
    }
    throw error;
  }
}
