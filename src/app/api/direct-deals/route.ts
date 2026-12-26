import { NextResponse } from "next/server";
import { ObjectId } from "mongodb";
import { getCurrentUser } from "@/lib/auth";
import { getDatabase, getMongoClient } from "@/lib/mongodb";
import { readJsonObjectLimited } from "@/lib/limited-json";
import { DIRECT_DEAL_CODE_TTL_MS, generateDirectDealCode, hashDirectDealCode, normalizeDirectDealInput } from "@/lib/direct-deals";
import { ensurePersonalSellerProfile, PersonalSellingAccessError } from "@/lib/personal-selling";

export const dynamic = "force-dynamic";
const NO_STORE = { "Cache-Control": "no-store" };
const DEAL_STATUS_TRANSITIONS: Record<string, readonly string[]> = {
  outstanding: ["in_transit", "cancelled"],
  in_transit: ["completed", "cancelled"],
  completed: [],
  cancelled: []
};

function isDuplicateKeyError(error: unknown) {
  return Boolean(error && typeof error === "object" && "code" in error && error.code === 11000);
}

export async function GET() {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "Authentication required." }, { status: 401, headers: NO_STORE });
  const db = await getDatabase();
  if (user.role === "staff" || user.sellerStatus === "suspended") return NextResponse.json({ error: "Direct-deal access is not available for this account." }, { status: 403, headers: NO_STORE });
  const filter = { $or: [{ sellerId: user._id }, { buyerId: user._id }] };
  const items = await db.collection("direct_deals").find(filter, { projection: { codeHash: 0 } })
    .sort({ updatedAt: -1, _id: -1 }).limit(100).toArray();
  return NextResponse.json({ items: items.map((item) => ({ ...item, viewerIsVendor: String(item.sellerId) === user._id.toString() })) }, { headers: NO_STORE });
}

export async function POST(request: Request) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "Authentication required." }, { status: 401, headers: NO_STORE });
  if (user.role === "staff" || user.sellerStatus === "suspended") return NextResponse.json({ error: "This account is not eligible to record direct deals." }, { status: 403, headers: NO_STORE });
  const parsed = await readJsonObjectLimited(request, 8 * 1024);
  if (parsed.kind === "too_large") return NextResponse.json({ error: "Request body is too large." }, { status: 413, headers: NO_STORE });
  if (parsed.kind !== "ok") return NextResponse.json({ error: "Invalid request body." }, { status: 400, headers: NO_STORE });
  const input = normalizeDirectDealInput(parsed.value);
  if (!input) return NextResponse.json({ error: "Check the deal, buyer email, price, quantity, and delivery details." }, { status: 400, headers: NO_STORE });

  const db = await getDatabase();
  const buyer = await db.collection("users").findOne({
    email: input.buyerEmail,
    role: { $in: ["buyer", "seller"] },
    emailVerifiedAt: { $exists: true },
    disabledAt: { $exists: false },
    suspendedAt: { $exists: false }
  }, { projection: { _id: 1 } });
  if (!buyer) return NextResponse.json({ error: "Unable to create this deal. Confirm the buyer email and try again." }, { status: 400, headers: NO_STORE });
  try {
    await ensurePersonalSellerProfile(db, user);
  } catch (error) {
    if (error instanceof PersonalSellingAccessError) return NextResponse.json({ error: error.message === "EMAIL_VERIFICATION_REQUIRED" ? "Verify the email on your Kejetia account before recording direct deals." : "This account is not eligible to record direct deals." }, { status: 403, headers: NO_STORE });
    return NextResponse.json({ error: "Selling access is temporarily unavailable. Please try again." }, { status: 503, headers: NO_STORE });
  }

  let code = "";
  let dealId: ObjectId | null = null;
  let codeExpiresAt: Date | null = null;
  try {
    const client = await getMongoClient();
    const session = client.startSession();
    try {
      // The unique codeHash index makes reservations atomic across concurrent
      // requests. TTL cleanup can lag, so expired reservations are removed
      // inside the same transaction before a code hash is reused.
      const activeCodes = db.collection<{
        _id?: ObjectId;
        codeHash: string;
        dealId: ObjectId;
        expiresAt: Date;
        createdAt: Date;
      }>("direct_deal_active_codes");
      await activeCodes.createIndex(
        { codeHash: 1 },
        { unique: true, name: "direct_deal_active_code_hash_unique" }
      );
      await activeCodes.createIndex(
        { expiresAt: 1 },
        { expireAfterSeconds: 0, name: "direct_deal_active_code_expiry" }
      );
      for (let attempt = 0; attempt < 5; attempt++) {
        const candidate = generateDirectDealCode();
        const candidateHash = hashDirectDealCode(candidate);
        const candidateDealId = new ObjectId();
        const now = new Date();
        const candidateExpiry = new Date(now.getTime() + DIRECT_DEAL_CODE_TTL_MS);
        try {
          await session.withTransaction(async () => {
            const legacyActiveDeal = await db.collection("direct_deals").findOne(
              { codeHash: candidateHash, codeExpiresAt: { $gt: now } },
              { projection: { _id: 1 }, session }
            );
            if (legacyActiveDeal) {
              const collision = new Error("Active retrieval-code collision.") as Error & { code: number };
              collision.code = 11000;
              throw collision;
            }
            await activeCodes.deleteOne({ codeHash: candidateHash, expiresAt: { $lte: now } }, { session });
            await activeCodes.insertOne(
              { codeHash: candidateHash, dealId: candidateDealId, expiresAt: candidateExpiry, createdAt: now },
              { session }
            );
            await db.collection("direct_deals").insertOne({
              _id: candidateDealId,
              sellerId: user._id,
              buyerId: buyer._id,
              sellerName: [user.firstName, user.surname].filter(Boolean).join(" ").slice(0, 120),
              productDescription: input.productDescription,
              quantity: input.quantity,
              agreedPrice: input.agreedPrice,
              currency: input.currency,
              deliveryPersonName: input.deliveryPersonName,
              deliveryPersonPhone: input.deliveryPersonPhone,
              originTown: input.originTown,
              destinationTown: input.destinationTown,
              destinationAddress: input.destinationAddress,
              deliveryNotes: input.deliveryNotes,
              status: "outstanding",
              codeHash: candidateHash,
              codeExpiresAt: candidateExpiry,
              createdAt: now,
              updatedAt: now
            }, { session });
            await db.collection("direct_deal_audit").insertOne(
              { dealId: candidateDealId, actorId: user._id, action: "created", createdAt: now },
              { session }
            );
          });
          code = candidate;
          dealId = candidateDealId;
          codeExpiresAt = candidateExpiry;
          break;
        } catch (error) {
          if (isDuplicateKeyError(error)) continue;
          throw error;
        }
      }
    } finally {
      await session.endSession();
    }
  } catch {
    return NextResponse.json({ error: "We could not confirm that the deal was created. Check your deal history before retrying, or contact support if it is missing." }, { status: 503, headers: NO_STORE });
  }
  if (!code || !dealId || !codeExpiresAt) {
    return NextResponse.json({ error: "A unique retrieval code could not be reserved. Please try again." }, { status: 503, headers: NO_STORE });
  }
  return NextResponse.json({
    item: { id: dealId.toString(), productDescription: input.productDescription, agreedPrice: input.agreedPrice, currency: input.currency, status: "outstanding" },
    retrievalCode: code,
    codeExpiresAt: codeExpiresAt.toISOString()
  }, { status: 201, headers: NO_STORE });
}

export async function PATCH(request: Request) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "Authentication required." }, { status: 401, headers: NO_STORE });
  if (user.role === "staff" || user.sellerStatus === "suspended") return NextResponse.json({ error: "This account is not eligible to update direct deals." }, { status: 403, headers: NO_STORE });
  const parsed = await readJsonObjectLimited(request, 2 * 1024);
  if (parsed.kind !== "ok") return NextResponse.json({ error: "Invalid request body." }, { status: parsed.kind === "too_large" ? 413 : 400, headers: NO_STORE });
  const id = typeof parsed.value.id === "string" ? parsed.value.id : "";
  const status = typeof parsed.value.status === "string" ? parsed.value.status : "";
  if (!ObjectId.isValid(id) || !Object.prototype.hasOwnProperty.call(DEAL_STATUS_TRANSITIONS, status)) {
    return NextResponse.json({ error: "Invalid deal update." }, { status: 400, headers: NO_STORE });
  }

  const allowedFrom = Object.entries(DEAL_STATUS_TRANSITIONS)
    .filter(([, destinations]) => destinations.includes(status))
    .map(([source]) => source);
  if (allowedFrom.length === 0) {
    return NextResponse.json({ error: "That deal status cannot be selected from the current state." }, { status: 409, headers: NO_STORE });
  }
  const db = await getDatabase();
  const client = await getMongoClient();
  const session = client.startSession();
  const now = new Date();
  let matched = false;
  try {
    await session.withTransaction(async () => {
      const result = await db.collection("direct_deals").updateOne(
        { _id: new ObjectId(id), sellerId: user._id, status: { $in: allowedFrom } },
        { $set: { status, updatedAt: now } },
        { session }
      );
      matched = result.matchedCount === 1;
      if (matched) {
        await db.collection("direct_deal_audit").insertOne(
          { dealId: new ObjectId(id), actorId: user._id, action: "status_changed", status, createdAt: now },
          { session }
        );
      }
    });
  } catch {
    return NextResponse.json({ error: "Unable to update this deal safely. Please retry." }, { status: 503, headers: NO_STORE });
  } finally {
    await session.endSession();
  }
  if (!matched) return NextResponse.json({ error: "Deal not found or status transition not allowed." }, { status: 404, headers: NO_STORE });
  return NextResponse.json({ updated: true }, { headers: NO_STORE });
}
