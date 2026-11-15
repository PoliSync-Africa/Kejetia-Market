import { ObjectId } from "mongodb";
import { NextResponse } from "next/server";
import { getCurrentSuperAdmin } from "@/lib/super-admin-auth";
import { getDatabase, getMongoClient } from "@/lib/mongodb";
import { readJsonObjectLimited } from "@/lib/limited-json";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

export async function PATCH(request: Request) {
  const admin = await getCurrentSuperAdmin({ requireRecentMfa: true });
  if (!admin) return NextResponse.json({ error: "A Super Admin session with recent MFA is required." }, { status: 403, headers: { "Cache-Control": "no-store" } });
  const id = new URL(request.url).pathname.split("/").filter(Boolean).pop() || "";
  if (!ObjectId.isValid(id)) return NextResponse.json({ error: "Invalid investigation ID." }, { status: 400 });
  const parsed = await readJsonObjectLimited(request, 16 * 1024);
  if (parsed.kind === "too_large") return NextResponse.json({ error: "Request body is too large." }, { status: 413 });
  if (parsed.kind !== "ok") return NextResponse.json({ error: "Invalid request body." }, { status: 400 });
  const body = parsed.value;
  const status = body.status;
  const note = typeof body.note === "string" ? body.note.trim().slice(0, 1500) : "";
  const outcome = typeof body.outcome === "string" ? body.outcome.trim().slice(0, 80) : "";
  if (!["reviewing", "resolved", "closed"].includes(String(status)) || note.length < 20) {
    return NextResponse.json({ error: "Choose a valid investigation status and provide a note of at least 20 characters." }, { status: 400 });
  }
  if (status === "resolved" && !["substantiated", "not_substantiated", "inconclusive", "referred"].includes(outcome)) {
    return NextResponse.json({ error: "A resolved investigation requires a documented outcome." }, { status: 400 });
  }
  const db = await getDatabase();
  const client = await getMongoClient();
  const session = client.startSession();
  let resultState: { ok: boolean; error?: string } = { ok: false, error: "Investigation not found." };
  try {
    await session.withTransaction(async () => {
      const now = new Date();
      const existing = await db.collection("advertising_investigations").findOne({ _id: new ObjectId(id) }, { session });
      if (!existing) { resultState = { ok: false, error: "Investigation not found." }; return; }
      if (["resolved", "closed"].includes(String(existing.status)) && status !== existing.status) {
        resultState = { ok: false, error: "Resolved or closed investigations cannot be reopened through this endpoint." }; return;
      }
      const updated = await db.collection("advertising_investigations").updateOne(
        { _id: existing._id, status: existing.status, updatedAt: existing.updatedAt ?? null },
        { $set: { status, outcome: status === "resolved" ? outcome : (existing.outcome ?? null), resolutionNote: note, reviewedBy: admin._id, reviewedAt: now, updatedAt: now } },
        { session }
      );
      if (updated.matchedCount !== 1) { resultState = { ok: false, error: "Investigation changed concurrently. Refresh and try again." }; return; }
      await db.collection("admin_audit_log").insertOne({
        actorId: admin._id, action: "advertising_investigation_updated", targetId: existing._id,
        campaignId: existing.campaignId, note, previousStatus: existing.status, nextStatus: status,
        outcome: status === "resolved" ? outcome : null, createdAt: now
      }, { session });
      resultState = { ok: true };
    });
  } finally {
    await session.endSession();
  }
  if (!resultState.ok) return NextResponse.json({ error: resultState.error }, { status: resultState.error === "Investigation not found." ? 404 : 409, headers: { "Cache-Control": "no-store" } });
  return NextResponse.json({ ok: true, status }, { headers: { "Cache-Control": "no-store" } });
}
