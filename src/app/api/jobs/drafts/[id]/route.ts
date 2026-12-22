import { NextResponse } from "next/server";
import { ObjectId } from "mongodb";
import { getCurrentUser } from "@/lib/auth";
import { getDatabase } from "@/lib/mongodb";
import { readJsonObjectLimited } from "@/lib/limited-json";
import { normalizeJobDraft } from "@/lib/jobs-careers-rules.mjs";

export const dynamic = "force-dynamic";
const NO_STORE = { "Cache-Control": "no-store, private" };

type RouteContext = { params: Promise<{ id: string }> };

export async function PATCH(request: Request, context: RouteContext) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "Sign in to update your private draft." }, { status: 401, headers: NO_STORE });
  const { id } = await context.params;
  if (!ObjectId.isValid(id)) return NextResponse.json({ error: "Draft not found." }, { status: 404, headers: NO_STORE });
  const parsed = await readJsonObjectLimited(request, 64 * 1024);
  if (parsed.kind !== "ok") return NextResponse.json({ error: parsed.kind === "too_large" ? "Draft is too large." : "Provide valid draft details." }, { status: parsed.kind === "too_large" ? 413 : 400, headers: NO_STORE });
  const expectedVersion = parsed.value.expectedVersion;
  if (!Number.isSafeInteger(expectedVersion) || Number(expectedVersion) < 1) {
    return NextResponse.json({ error: "A valid expectedVersion is required to prevent overwriting newer edits." }, { status: 400, headers: NO_STORE });
  }
  const db = await getDatabase();
  const pendingPayment = await db.collection("job_careers_payments").findOne({ userId: user._id, draftIds: new ObjectId(id), status: { $in: ["initializing", "initialization_unknown", "pending"] } }, { projection: { reference: 1 } });
  if (pendingPayment) return NextResponse.json({ error: "This draft is locked while its payment is unresolved. Verify or reconcile the existing payment before editing or deleting it.", reference: pendingPayment.reference }, { status: 409, headers: NO_STORE });
  const drafts = db.collection("job_drafts");
  const existing = await drafts.findOne({ _id: new ObjectId(id), ownerId: user._id, status: "draft" });
  if (!existing) return NextResponse.json({ error: "Draft not found or no longer editable." }, { status: 404, headers: NO_STORE });
  if (existing.version !== expectedVersion) {
    return NextResponse.json({
      error: "This draft changed in another tab or device. Reload the latest saved version before editing again.",
      conflict: true,
      currentVersion: existing.version,
      lastSavedAt: existing.updatedAt
    }, { status: 409, headers: NO_STORE });
  }
  const normalized = normalizeJobDraft(parsed.value.content, String(existing.type));
  if (!normalized.ok) return NextResponse.json({ error: normalized.error }, { status: 400, headers: NO_STORE });
  if (existing.type === "seeker_profile" && normalized.value.cvFileId) {
    const fileId = String(normalized.value.cvFileId);
    if (!ObjectId.isValid(fileId) || !await (await getDatabase()).collection("job_cv_files").findOne({ _id: new ObjectId(fileId), ownerId: user._id, status: "active" }, { projection: { _id: 1 } })) {
      return NextResponse.json({ error: "Choose a CV file uploaded to your own Kejetia account." }, { status: 400, headers: NO_STORE });
    }
  }
  const now = new Date();
  const result = await drafts.updateOne(
    { _id: existing._id, ownerId: user._id, status: "draft", version: expectedVersion },
    { $set: { content: normalized.value, updatedAt: now }, $inc: { version: 1 } }
  );
  if (result.modifiedCount !== 1) {
    const current = await drafts.findOne({ _id: existing._id, ownerId: user._id }, { projection: { version: 1, updatedAt: 1 } });
    return NextResponse.json({ error: "This draft changed in another tab or device. Reload before saving.", conflict: true, currentVersion: current?.version ?? null, lastSavedAt: current?.updatedAt ?? null }, { status: 409, headers: NO_STORE });
  }
  return NextResponse.json({
    item: {
      id: existing._id.toString(),
      type: existing.type,
      content: normalized.value,
      version: Number(expectedVersion) + 1,
      lastSavedAt: now,
      createdAt: existing.createdAt,
      status: "draft",
      paymentStatus: "unpaid"
    }
  }, { headers: NO_STORE });
}

export async function DELETE(_request: Request, context: RouteContext) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "Sign in to delete your private draft." }, { status: 401, headers: NO_STORE });
  const { id } = await context.params;
  if (!ObjectId.isValid(id)) return NextResponse.json({ error: "Draft not found." }, { status: 404, headers: NO_STORE });
  const db = await getDatabase();
  const pendingPayment = await db.collection("job_careers_payments").findOne({ userId: user._id, draftIds: new ObjectId(id), status: { $in: ["initializing", "initialization_unknown", "pending"] } }, { projection: { reference: 1 } });
  if (pendingPayment) return NextResponse.json({ error: "This draft is locked while its payment is unresolved. Verify or reconcile the existing payment before deleting it.", reference: pendingPayment.reference }, { status: 409, headers: NO_STORE });
  const result = await db.collection("job_drafts").deleteOne({
    _id: new ObjectId(id),
    ownerId: user._id,
    status: "draft"
  });
  if (result.deletedCount !== 1) return NextResponse.json({ error: "Draft not found or no longer deletable." }, { status: 404, headers: NO_STORE });
  return NextResponse.json({ ok: true, deleted: true }, { headers: NO_STORE });
}
