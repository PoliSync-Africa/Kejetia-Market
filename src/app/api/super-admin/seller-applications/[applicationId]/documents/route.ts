import { GetObjectCommand, S3Client } from "@aws-sdk/client-s3";
import { ObjectId } from "mongodb";
import { NextResponse } from "next/server";
import { getCurrentSuperAdmin } from "@/lib/super-admin-auth";
import { getDatabase } from "@/lib/mongodb";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const NO_STORE = { "Cache-Control": "no-store", "X-Content-Type-Options": "nosniff" };
const ALLOWED_DOCUMENTS = ["cardFront", "cardBack", "passportPhoto", "businessDocument"] as const;
type DocumentKind = (typeof ALLOWED_DOCUMENTS)[number];

export async function GET(request: Request, context: { params: Promise<{ applicationId: string }> }) {
  const user = await getCurrentSuperAdmin({ requireRecentMfa: true });
  if (!user) {
    return NextResponse.json({ error: "Super-admin access required." }, { status: 403, headers: NO_STORE });
  }

  const { applicationId } = await context.params;
  if (!ObjectId.isValid(applicationId)) return NextResponse.json({ error: "Invalid application ID." }, { status: 400, headers: NO_STORE });
  const kind = new URL(request.url).searchParams.get("kind");
  if (!kind || !ALLOWED_DOCUMENTS.includes(kind as DocumentKind)) {
    return NextResponse.json({ error: "Choose a valid vendor document." }, { status: 400, headers: NO_STORE });
  }
  const isBusinessDocument = kind === "businessDocument";
  const rawIndex = new URL(request.url).searchParams.get("index") || "0";
  const documentIndex = /^\d+$/.test(rawIndex) ? Number(rawIndex) : -1;
  if (isBusinessDocument && (!Number.isInteger(documentIndex) || documentIndex < 0 || documentIndex > 4)) {
    return NextResponse.json({ error: "Choose a valid business document index." }, { status: 400, headers: NO_STORE });
  }

  const db = await getDatabase();
  const profile = await db.collection("seller_profiles").findOne(
    { _id: new ObjectId(applicationId), status: "pending" },
    { projection: { identityDocuments: 1, businessDocumentKeys: 1, userId: 1 } }
  );
  if (!profile || !(profile.userId instanceof ObjectId)) {
    return NextResponse.json({ error: "Pending seller application not found." }, { status: 404, headers: NO_STORE });
  }

  const account = await db.collection("users").findOne(
    { _id: profile.userId, role: "seller", sellerStatus: "pending" },
    { projection: { _id: 1 } }
  );
  if (!account) return NextResponse.json({ error: "Application is not linked to a pending seller account." }, { status: 409, headers: NO_STORE });

  const key = isBusinessDocument
    ? (Array.isArray(profile.businessDocumentKeys) ? profile.businessDocumentKeys[documentIndex] : null)
    : profile.identityDocuments && typeof profile.identityDocuments === "object"
      ? (profile.identityDocuments as Record<string, unknown>)[kind]
      : null;
  const validBusinessKey = typeof key === "string" && profile.userId instanceof ObjectId && (
    key.startsWith(`seller-verification/${profile.userId.toString()}/business-document-`) ||
    key.startsWith(`business-documents/${profile.userId.toString()}/business-document-`)
  );
  if (typeof key !== "string" || (isBusinessDocument ? !validBusinessKey : !key.startsWith("seller-verification/pending/"))) {
    return NextResponse.json({ error: "This vendor document is not available." }, { status: 404, headers: NO_STORE });
  }

  const bucket = process.env.R2_PRIVATE_BUCKET_NAME;
  const endpoint = process.env.R2_ENDPOINT;
  const accessKeyId = process.env.R2_ACCESS_KEY_ID;
  const secretAccessKey = process.env.R2_SECRET_ACCESS_KEY;
  if (!bucket || !endpoint || !accessKeyId || !secretAccessKey) {
    return NextResponse.json({ error: "Private identity-document storage is not configured." }, { status: 503, headers: NO_STORE });
  }

  const client = new S3Client({ region: "auto", endpoint, credentials: { accessKeyId, secretAccessKey } });
  try {
    const result = await client.send(new GetObjectCommand({ Bucket: bucket, Key: key }));
    if (!result.Body) return NextResponse.json({ error: "Identity document content is unavailable." }, { status: 502, headers: NO_STORE });
    const allowedTypes = new Set(["image/webp", "image/jpeg", "image/png", "application/pdf"]);
    const contentType = result.ContentType && allowedTypes.has(result.ContentType) ? result.ContentType : "application/octet-stream";
    const headers: Record<string, string> = {
      ...NO_STORE,
      "Content-Type": contentType,
      "Content-Disposition": `inline; filename="${isBusinessDocument ? `vendor-business-certificate-${documentIndex + 1}` : `seller-identity-${kind}`}"`
    };
    if (typeof result.ContentLength === "number") headers["Content-Length"] = String(result.ContentLength);
    return new Response(result.Body.transformToWebStream(), { status: 200, headers });
  } catch {
    return NextResponse.json({ error: "Could not retrieve the private identity document." }, { status: 502, headers: NO_STORE });
  } finally {
    client.destroy();
  }
}
