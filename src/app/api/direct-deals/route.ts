import { NextResponse } from "next/server";
import { ObjectId } from "mongodb";
import { getCurrentUser } from "@/lib/auth";
import { getDatabase } from "@/lib/mongodb";
import { readJsonObjectLimited } from "@/lib/limited-json";
import { DIRECT_DEAL_CODE_TTL_MS, generateDirectDealCode, hashDirectDealCode, normalizeDirectDealInput } from "@/lib/direct-deals";

export const dynamic = "force-dynamic";
const NO_STORE = { "Cache-Control": "no-store" };

export async function GET() {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "Authentication required." }, { status: 401, headers: NO_STORE });
  const db = await getDatabase();
  const filter = user.role === "seller" && user.sellerStatus === "approved"
    ? { sellerId: user._id }
    : user.role === "buyer"
      ? { buyerId: user._id }
      : null;
  if (!filter) return NextResponse.json({ error: "Direct-deal access is not available for this account." }, { status: 403, headers: NO_STORE });
  const items = await db.collection("direct_deals").find(filter, { projection: { codeHash: 0 } })
    .sort({ updatedAt: -1, _id: -1 }).limit(100).toArray();
  return NextResponse.json({ items }, { headers: NO_STORE });
}

export async function POST(request: Request) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "Authentication required." }, { status: 401, headers: NO_STORE });
  if (user.role !== "seller" || user.sellerStatus !== "approved") {
    return NextResponse.json({ error: "Approved vendor access required." }, { status: 403, headers: NO_STORE });
  }
  const parsed = await readJsonObjectLimited(request, 8 * 1024);
  if (parsed.kind === "too_large") return NextResponse.json({ error: "Request body is too large." }, { status: 413, headers: NO_STORE });
  if (parsed.kind !== "ok") return NextResponse.json({ error: "Invalid request body." }, { status: 400, headers: NO_STORE });
  const input = normalizeDirectDealInput(parsed.value);
  if (!input) return NextResponse.json({ error: "Check the deal, buyer email, price, quantity, and delivery details." }, { status: 400, headers: NO_STORE });

  const db = await getDatabase();
  // Match only an existing buyer account. Use a generic failure to avoid
  // exposing account existence to vendors.
  const buyer = await db.collection("users").findOne({
    email: input.buyerEmail,
    role: "buyer",
    emailVerifiedAt: { $exists: true },
    disabledAt: { $exists: false },
    suspendedAt: { $exists: false }
  }, { projection: { _id: 1 } });
  if (!buyer) return NextResponse.json({ error: "Unable to create this deal. Confirm the buyer email and try again." }, { status: 400, headers: NO_STORE });

  let code = "";
  let codeHash = "";
  try {
    // Avoid active-code collisions for the same buyer so a code identifies one deal.
    for (let attempt = 0; attempt < 5; attempt++) {
      const candidate = generateDirectDealCode();
      const candidateHash = hashDirectDealCode(candidate);
      const existing = await db.collection("direct_deals").findOne({
        buyerId: buyer._id,
        codeHash: candidateHash,
        codeExpiresAt: { $gt: new Date() }
      }, { projection: { _id: 1 } });
      if (!existing) {
        code = candidate;
        codeHash = candidateHash;
        break;
      }
    }
    if (!code || !codeHash) return NextResponse.json({ error: "Direct-deal retrieval is temporarily unavailable." }, { status: 503, headers: NO_STORE });
  } catch {
    return NextResponse.json({ error: "Direct-deal retrieval is temporarily unavailable." }, { status: 503, headers: NO_STORE });
  }
  const now = new Date();
  const result = await db.collection("direct_deals").insertOne({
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
    codeHash,
    codeExpiresAt: new Date(now.getTime() + DIRECT_DEAL_CODE_TTL_MS),
    createdAt: now,
    updatedAt: now
  });
  await db.collection("direct_deal_audit").insertOne({ dealId: result.insertedId, actorId: user._id, action: "created", createdAt: now });
  // The six-digit code is returned once only. It is never persisted or logged.
  return NextResponse.json({
    item: { id: result.insertedId.toString(), productDescription: input.productDescription, agreedPrice: input.agreedPrice, currency: input.currency, status: "outstanding" },
    retrievalCode: code,
    codeExpiresAt: new Date(now.getTime() + DIRECT_DEAL_CODE_TTL_MS).toISOString()
  }, { status: 201, headers: NO_STORE });
}

export async function PATCH(request: Request) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "Authentication required." }, { status: 401, headers: NO_STORE });
  if (user.role !== "seller" || user.sellerStatus !== "approved") return NextResponse.json({ error: "Approved vendor access required." }, { status: 403, headers: NO_STORE });
  const parsed = await readJsonObjectLimited(request, 2 * 1024);
  if (parsed.kind !== "ok") return NextResponse.json({ error: "Invalid request body." }, { status: parsed.kind === "too_large" ? 413 : 400, headers: NO_STORE });
  const id = typeof parsed.value.id === "string" ? parsed.value.id : "";
  const status = parsed.value.status;
  if (!ObjectId.isValid(id) || !["outstanding", "in_transit", "completed", "cancelled"].includes(String(status))) {
    return NextResponse.json({ error: "Invalid deal update." }, { status: 400, headers: NO_STORE });
  }
  const allowedFrom = status === "in_transit" ? ["outstanding"] : ["outstanding", "in_transit"];
  const db = await getDatabase();
  const now = new Date();
  const result = await db.collection("direct_deals").updateOne(
    { _id: new ObjectId(id), sellerId: user._id, status: { $in: allowedFrom } },
    { $set: { status, updatedAt: now } }
  );
  if (!result.matchedCount) return NextResponse.json({ error: "Deal not found or status transition not allowed." }, { status: 404, headers: NO_STORE });
  await db.collection("direct_deal_audit").insertOne({ dealId: new ObjectId(id), actorId: user._id, action: "status_changed", status, createdAt: now });
  return NextResponse.json({ updated: true }, { headers: NO_STORE });
}
