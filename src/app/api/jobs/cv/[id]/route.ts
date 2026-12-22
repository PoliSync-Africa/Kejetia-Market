import { NextResponse } from "next/server";
import { GetObjectCommand, S3Client } from "@aws-sdk/client-s3";
import { ObjectId } from "mongodb";
import { getCurrentUser } from "@/lib/auth";
import { getDatabase } from "@/lib/mongodb";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
const NO_STORE = { "Cache-Control": "no-store, private", "X-Content-Type-Options": "nosniff" };

export async function GET(_request: Request, context: { params: Promise<{ id: string }> }) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "Sign in to access this private CV." }, { status: 401, headers: NO_STORE });
  const { id } = await context.params;
  if (!ObjectId.isValid(id)) return NextResponse.json({ error: "CV not found." }, { status: 404, headers: NO_STORE });
  const db = await getDatabase();
  const file = await db.collection("job_cv_files").findOne({ _id: new ObjectId(id), status: "active" });
  if (!file || typeof file.objectKey !== "string" || typeof file.ownerId?.toString !== "function") return NextResponse.json({ error: "CV not found." }, { status: 404, headers: NO_STORE });

  const ownerId = file.ownerId instanceof ObjectId ? file.ownerId : ObjectId.isValid(String(file.ownerId)) ? new ObjectId(String(file.ownerId)) : null;
  if (!ownerId) return NextResponse.json({ error: "CV not found." }, { status: 404, headers: NO_STORE });
  let authorised = ownerId.equals(user._id);
  if (!authorised) {
    const application = await db.collection("job_applications").findOne({
      applicantId: ownerId,
      employerId: user._id,
      cvFileId: file._id,
      status: { $nin: ["withdrawn", "unsuccessful"] }
    }, { projection: { _id: 1 } });
    authorised = Boolean(application);
  }
  if (!authorised) return NextResponse.json({ error: "You are not authorised to access this private CV." }, { status: 404, headers: NO_STORE });

  const bucket = process.env.R2_PRIVATE_BUCKET_NAME;
  const endpoint = process.env.R2_ENDPOINT;
  const accessKeyId = process.env.R2_ACCESS_KEY_ID;
  const secretAccessKey = process.env.R2_SECRET_ACCESS_KEY;
  if (!bucket || !endpoint || !accessKeyId || !secretAccessKey) return NextResponse.json({ error: "Private file storage is not configured." }, { status: 503, headers: NO_STORE });
  const client = new S3Client({ region: "auto", endpoint, credentials: { accessKeyId, secretAccessKey } });
  try {
    const object = await client.send(new GetObjectCommand({ Bucket: bucket, Key: file.objectKey }));
    if (!object.Body) return NextResponse.json({ error: "The private CV file is unavailable." }, { status: 404, headers: NO_STORE });
    const bytes = await object.Body.transformToByteArray();
    if (bytes.byteLength > 10 * 1024 * 1024) return NextResponse.json({ error: "The stored CV exceeds the supported download limit." }, { status: 413, headers: NO_STORE });
    const fileName = String(file.fileName || "candidate-cv").replace(/[\r\n"\\]/g, "_").slice(0, 120);
    return new Response(bytes, {
      headers: {
        ...NO_STORE,
        "Content-Type": file.contentType === "application/pdf" ? "application/pdf" : "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
        "Content-Disposition": "attachment; filename=\"" + fileName + "\"",
        "Content-Length": String(bytes.byteLength)
      }
    });
  } catch {
    return NextResponse.json({ error: "The private CV file could not be retrieved." }, { status: 502, headers: NO_STORE });
  } finally { client.destroy(); }
}
