import { NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth";
import { getDatabase } from "@/lib/mongodb";
import { readJsonObjectLimited } from "@/lib/limited-json";
import { DIRECT_DEAL_ATTEMPT_WINDOW_MS, DIRECT_DEAL_MAX_CODE_ATTEMPTS, hashDirectDealCode, isSixDigitCode } from "@/lib/direct-deals";

export const dynamic = "force-dynamic";
const NO_STORE = { "Cache-Control": "no-store" };

export async function POST(request: Request) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "Authentication required." }, { status: 401, headers: NO_STORE });
  const isBuyer = user.role === "buyer";
  const isVendor = user.role === "seller" && user.sellerStatus === "approved";
  if (!isBuyer && !isVendor) return NextResponse.json({ error: "Buyer or approved vendor account required." }, { status: 403, headers: NO_STORE });
  const parsed = await readJsonObjectLimited(request, 1024);
  const db = await getDatabase();
  const now = new Date();
  const windowStart = new Date(Math.floor(now.getTime() / DIRECT_DEAL_ATTEMPT_WINDOW_MS) * DIRECT_DEAL_ATTEMPT_WINDOW_MS);
  const attempts = db.collection("direct_deal_code_attempts");
  await Promise.all([
    attempts.createIndex({ userId: 1, windowStart: 1 }, { unique: true, name: "direct_deal_code_attempt_user_window" }),
    attempts.createIndex({ windowStart: 1 }, { expireAfterSeconds: 172800, name: "direct_deal_code_attempt_window_ttl" })
  ]);
  try {
    await attempts.updateOne(
      { userId: user._id, windowStart },
      { $inc: { attempts: 1 }, $setOnInsert: { createdAt: now } },
      { upsert: true }
    );
  } catch (error) {
    // Concurrent first attempts can race to create the unique window record.
    if (!(error && typeof error === "object" && "code" in error && error.code === 11000)) throw error;
    await attempts.updateOne({ userId: user._id, windowStart }, { $inc: { attempts: 1 } });
  }
  const attemptRecord = await attempts.findOne({ userId: user._id, windowStart }, { projection: { attempts: 1 } });
  if (Number(attemptRecord?.attempts || 0) > DIRECT_DEAL_MAX_CODE_ATTEMPTS) {
    await db.collection("direct_deal_audit").insertOne({ actorId: user._id, action: "retrieval_rate_limited", createdAt: now });
    return NextResponse.json({ error: "Too many attempts. Try again later." }, { status: 429, headers: NO_STORE });
  }
  if (parsed.kind !== "ok" || !isSixDigitCode(parsed.value.code)) {
    await db.collection("direct_deal_audit").insertOne({ actorId: user._id, action: "retrieval_failed", createdAt: now });
    return NextResponse.json({ error: "We could not retrieve that order. Check the code or open your order history." }, { status: 404, headers: NO_STORE });
  }

  let codeHash: string;
  try {
    codeHash = hashDirectDealCode(parsed.value.code);
  } catch {
    return NextResponse.json({ error: "Order retrieval is temporarily unavailable." }, { status: 503, headers: NO_STORE });
  }
  const ownerFilter = isBuyer ? { buyerId: user._id } : { sellerId: user._id };
  const deal = await db.collection("direct_deals").findOne({
    ...ownerFilter,
    codeHash,
    codeExpiresAt: { $gt: now }
  }, { projection: { codeHash: 0 } });
  // Same response for unknown, expired, or another buyer's code; never perform
  // a code-only lookup that can reveal another person's order or contact data.
  if (!deal) {
    await db.collection("direct_deal_audit").insertOne({ actorId: user._id, action: "retrieval_failed", createdAt: now });
    return NextResponse.json({ error: "We could not retrieve that order. Check the code or open your order history." }, { status: 404, headers: NO_STORE });
  }
  await db.collection("direct_deal_audit").insertOne({ dealId: deal._id, actorId: user._id, action: "retrieved", createdAt: now });
  await db.collection("direct_deals").updateOne(
    { _id: deal._id, buyerId: user._id },
    { $set: { lastRetrievedAt: now } }
  );
  return NextResponse.json({ item: deal }, { headers: NO_STORE });
}
