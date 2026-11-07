import { NextResponse } from "next/server";
import { GetObjectCommand, S3Client } from "@aws-sdk/client-s3";
import { ObjectId } from "mongodb";
import { getCurrentSuperAdmin } from "@/lib/super-admin-auth";
import { getDatabase } from "@/lib/mongodb";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

const DOCUMENT_FIELDS: Record<string, "ghanaCardFrontKey" | "ghanaCardBackKey" | "passportPhotoKey"> = {
  "ghana-card-front": "ghanaCardFrontKey",
  "ghana-card-back": "ghanaCardBackKey",
  "passport-photo": "passportPhotoKey"
};

export async function GET(
  _request: Request,
  context: { params: Promise<{ applicationId: string; documentType: string }> }
) {
  const actor = await getCurrentSuperAdmin({ requireRecentMfa: true });
  if (!actor) {
    return NextResponse.json({ error: "Super-admin access required." }, { status: 403, headers: { "Cache-Control": "no-store" } });
  }

  const { applicationId, documentType } = await context.params;
  if (!ObjectId.isValid(applicationId) || !DOCUMENT_FIELDS[documentType]) {
    return NextResponse.json({ error: "A valid application and identity document are required." }, { status: 400, headers: { "Cache-Control": "no-store" } });
  }

  const db = await getDatabase();
  const profile = await db.collection("seller_profiles").findOne(
    { _id: new ObjectId(applicationId) },
    { projection: { [DOCUMENT_FIELDS[documentType]]: 1 } }
  );
  const key = profile?.[DOCUMENT_FIELDS[documentType]];
  if (typeof key !== "string" || !key.startsWith("seller-verification/")) {
    return NextResponse.json({ error: "This identity document is not available." }, { status: 404, headers: { "Cache-Control": "no-store" } });
  }

  const bucket = process.env.R2_PRIVATE_BUCKET_NAME;
  const endpoint = process.env.R2_ENDPOINT;
  const accessKeyId = process.env.R2_ACCESS_KEY_ID;
  const secretAccessKey = process.env.R2_SECRET_ACCESS_KEY;
  if (!bucket || !endpoint || !accessKeyId || !secretAccessKey) {
    return NextResponse.json({ error: "Private document storage is not configured." }, { status: 503, headers: { "Cache-Control": "no-store" } });
  }

  const client = new S3Client({ region: "auto", endpoint, credentials: { accessKeyId, secretAccessKey } });
  try {
    const result = await client.send(new GetObjectCommand({ Bucket: bucket, Key: key }));
    if (!result.Body) return NextResponse.json({ error: "The stored document is empty." }, { status: 404, headers: { "Cache-Control": "no-store" } });
    const bytes = await result.Body.transformToByteArray();
    const responseBody = new ArrayBuffer(bytes.byteLength);
    new Uint8Array(responseBody).set(bytes);
    return new NextResponse(responseBody, {
      headers: {
        "Content-Type": result.ContentType || "application/octet-stream",
        "Content-Length": String(bytes.byteLength),
        "Content-Disposition": "inline",
        "Cache-Control": "private, no-store, max-age=0",
        "X-Content-Type-Options": "nosniff"
      }
    });
  } catch {
    return NextResponse.json({ error: "Unable to retrieve the private identity document." }, { status: 502, headers: { "Cache-Control": "no-store" } });
  } finally {
    client.destroy();
  }
}
