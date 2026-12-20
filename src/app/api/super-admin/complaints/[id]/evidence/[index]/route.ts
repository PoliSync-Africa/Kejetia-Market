import { NextResponse } from "next/server";
import { GetObjectCommand, S3Client } from "@aws-sdk/client-s3";
import { ObjectId } from "mongodb";
import { getCurrentSuperAdmin } from "@/lib/super-admin-auth";
import { getDatabase } from "@/lib/mongodb";
import { validateComplaintEvidenceKeys } from "@/lib/kejetia-assist-rules.mjs";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";
const NO_STORE = { "Cache-Control": "no-store" };

/** A Super Admin with recent MFA opens one piece of evidence attached to a complaint. */
export async function GET(_request: Request, context: { params: Promise<{ id: string; index: string }> }) {
  const admin = await getCurrentSuperAdmin({ requireRecentMfa: true });
  if (!admin) return NextResponse.json({ error: "Super Admin access with recent MFA is required." }, { status: 403, headers: NO_STORE });
  const { id, index } = await context.params;
  const position = Number(index);
  if (!ObjectId.isValid(id) || !Number.isSafeInteger(position) || position < 0 || position > 2) return NextResponse.json({ error: "This evidence is not available." }, { status: 400, headers: NO_STORE });
  const db = await getDatabase();
  const complaint = await db.collection("user_complaints").findOne({ _id: new ObjectId(id) }, { projection: { reporterId: 1, evidenceKeys: 1 } });
  // Only keys inside the reporter's own evidence folder are ever read.
  const owned = validateComplaintEvidenceKeys(complaint?.evidenceKeys, complaint?.reporterId?.toString?.());
  const key = owned.ok ? owned.keys[position] : undefined;
  if (!key) return NextResponse.json({ error: "This evidence is not available." }, { status: 404, headers: NO_STORE });
  const bucket = process.env.R2_PRIVATE_BUCKET_NAME;
  const endpoint = process.env.R2_ENDPOINT;
  const accessKeyId = process.env.R2_ACCESS_KEY_ID;
  const secretAccessKey = process.env.R2_SECRET_ACCESS_KEY;
  if (!bucket || !endpoint || !accessKeyId || !secretAccessKey) return NextResponse.json({ error: "Private storage is not configured." }, { status: 503, headers: NO_STORE });
  const client = new S3Client({ region: "auto", endpoint, credentials: { accessKeyId, secretAccessKey } });
  try {
    const result = await client.send(new GetObjectCommand({ Bucket: bucket, Key: key }));
    if (!result.Body) return NextResponse.json({ error: "This evidence is not available." }, { status: 404, headers: NO_STORE });
    const bytes = await result.Body.transformToByteArray();
    const body = new ArrayBuffer(bytes.byteLength);
    new Uint8Array(body).set(bytes);
    await db.collection("admin_audit_log").insertOne({ actorId: admin._id, actorType: "super_admin", action: "complaint_evidence_viewed", targetId: new ObjectId(id), note: `Evidence ${position + 1}`, createdAt: new Date() }).catch(() => undefined);
    return new NextResponse(body, { headers: {
      "Content-Type": /^image\/(?:webp|jpeg|png)$/.test(result.ContentType || "") ? String(result.ContentType) : "application/octet-stream",
      "Content-Length": String(bytes.byteLength), "Content-Disposition": "inline", "Cache-Control": "private, no-store, max-age=0", "X-Content-Type-Options": "nosniff"
    } });
  } catch {
    return NextResponse.json({ error: "The evidence could not be opened." }, { status: 502, headers: NO_STORE });
  } finally { client.destroy(); }
}
