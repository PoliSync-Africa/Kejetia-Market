import { NextResponse } from "next/server";
import { ObjectId } from "mongodb";
import { getCurrentUser } from "@/lib/auth";
import { getDatabase, getMongoClient } from "@/lib/mongodb";
import { readJsonObjectLimited } from "@/lib/limited-json";
import { consumeAuthRateLimit } from "@/lib/auth-rate-limits";
import { DIRECT_DEAL_CODE_TTL_MS, generateDirectDealCode, hashDirectDealCode } from "@/lib/direct-deals";

export const dynamic = "force-dynamic";
const NO_STORE = { "Cache-Control": "no-store" };

function isDuplicateKeyError(error: unknown) {
  return Boolean(error && typeof error === "object" && "code" in error && error.code === 11000);
}

export async function POST(request: Request) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "Authentication required." }, { status: 401, headers: NO_STORE });
  if (user.role !== "seller" || user.sellerStatus !== "approved") {
    return NextResponse.json({ error: "Approved vendor access required." }, { status: 403, headers: NO_STORE });
  }
  const parsed = await readJsonObjectLimited(request, 2 * 1024);
  if (parsed.kind !== "ok") return NextResponse.json({ error: "Invalid deal code recovery request." }, { status: parsed.kind === "too_large" ? 413 : 400, headers: NO_STORE });
  const id = typeof parsed.value.id === "string" ? parsed.value.id : "";
  if (!ObjectId.isValid(id)) return NextResponse.json({ error: "Deal not found." }, { status: 404, headers: NO_STORE });

  const db = await getDatabase();
  const allowed = await consumeAuthRateLimit(db, "direct-deal-code-reissue:" + user._id.toString(), 10, 60 * 60 * 1000);
  if (!allowed) return NextResponse.json({ error: "Too many replacement-code requests. Try again later." }, { status: 429, headers: { ...NO_STORE, "Retry-After": "3600" } });
  const deals = db.collection("direct_deals");
  const dealId = new ObjectId(id);
  const ownedDeal = await deals.findOne({ _id: dealId, sellerId: user._id }, { projection: { _id: 1 } });
  if (!ownedDeal) return NextResponse.json({ error: "Deal not found." }, { status: 404, headers: NO_STORE });

  const activeCodes = db.collection<{ codeHash: string; dealId: ObjectId; expiresAt: Date; createdAt: Date }>("direct_deal_active_codes");
  await Promise.all([
    activeCodes.createIndex({ codeHash: 1 }, { unique: true, name: "direct_deal_active_code_hash_unique" }),
    activeCodes.createIndex({ expiresAt: 1 }, { expireAfterSeconds: 0, name: "direct_deal_active_code_expiry" })
  ]);

  let retrievalCode = "";
  let codeExpiresAt: Date | null = null;
  const client = await getMongoClient();
  const session = client.startSession();
  try {
    for (let attempt = 0; attempt < 5; attempt++) {
      const candidate = generateDirectDealCode();
      let candidateHash: string;
      try {
        candidateHash = hashDirectDealCode(candidate);
      } catch {
        return NextResponse.json({ error: "Deal code recovery is not configured securely." }, { status: 503, headers: NO_STORE });
      }
      const now = new Date();
      const expiry = new Date(now.getTime() + DIRECT_DEAL_CODE_TTL_MS);
      try {
        await session.withTransaction(async () => {
          const current = await deals.findOne({ _id: dealId, sellerId: user._id }, { session, projection: { _id: 1 } });
          if (!current) throw new Error("DEAL_NOT_FOUND");
          const legacyCollision = await deals.findOne(
            { _id: { $ne: dealId }, codeHash: candidateHash, codeExpiresAt: { $gt: now } },
            { session, projection: { _id: 1 } }
          );
          if (legacyCollision) {
            const collision = new Error("Active retrieval-code collision.") as Error & { code: number };
            collision.code = 11000;
            throw collision;
          }
          await activeCodes.deleteMany({ dealId }, { session });
          await activeCodes.insertOne({ codeHash: candidateHash, dealId, expiresAt: expiry, createdAt: now }, { session });
          const updated = await deals.updateOne(
            { _id: dealId, sellerId: user._id },
            { $set: { codeHash: candidateHash, codeExpiresAt: expiry, updatedAt: now } },
            { session }
          );
          if (updated.matchedCount !== 1) throw new Error("DEAL_NOT_FOUND");
          await db.collection("direct_deal_audit").insertOne(
            { dealId, actorId: user._id, action: "code_reissued", createdAt: now },
            { session }
          );
        });
        retrievalCode = candidate;
        codeExpiresAt = expiry;
        break;
      } catch (error) {
        if (isDuplicateKeyError(error)) continue;
        if (error instanceof Error && error.message === "DEAL_NOT_FOUND") {
          return NextResponse.json({ error: "Deal not found." }, { status: 404, headers: NO_STORE });
        }
        return NextResponse.json({ error: "A replacement code could not be generated safely. Please try again." }, { status: 503, headers: NO_STORE });
      }
    }
  } finally {
    await session.endSession();
  }

  if (!retrievalCode || !codeExpiresAt) {
    return NextResponse.json({ error: "A unique replacement code could not be reserved. Please try again." }, { status: 503, headers: NO_STORE });
  }
  return NextResponse.json({ retrievalCode, codeExpiresAt: codeExpiresAt.toISOString() }, { headers: NO_STORE });
}
