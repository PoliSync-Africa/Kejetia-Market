import { timingSafeEqual } from "node:crypto";
import { NextResponse } from "next/server";
import { getMongoClient } from "@/lib/mongodb";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";
export const maxDuration = 120;

const ACTIVE_DISPUTES = ["open", "pending", "under_review", "escalated"];
const OPEN_PAYOUT_STATES = ["held_pending_delivery_confirmation", "held_pending_manual_review", "eligible_pending_settlement", "pending", "processing"];

function authorized(request: Request) {
  const secret = process.env.CRON_SECRET?.trim();
  const supplied = request.headers.get("authorization") || "";
  if (!secret || !supplied.startsWith("Bearer ")) return false;
  const expected = Buffer.from(secret);
  const actual = Buffer.from(supplied.slice(7).trim());
  return expected.length === actual.length && timingSafeEqual(expected, actual);
}

export async function POST(request: Request) {
  if (!process.env.CRON_SECRET) return NextResponse.json({ error: "Scheduled account cleanup is not configured." }, { status: 503 });
  if (!authorized(request)) return NextResponse.json({ error: "Unauthorized." }, { status: 401 });

  const client = await getMongoClient();
  const db = client.db(process.env.MONGODB_DB || "kejetia_market");
  const now = new Date();
  const candidates = await db.collection("users").find({
    deletionRequestedAt: { $type: "date" },
    scheduledDeletionAt: { $lte: now },
    disabledAt: true
  }).sort({ scheduledDeletionAt: 1 }).limit(100).toArray();

  let anonymized = 0;
  let deferred = 0;
  for (const user of candidates) {
    const sellerId = user._id.toString();
    const activeClaim = await db.collection("orders").findOne({
      $or: [
        { buyerId: user._id, $or: [
          { "dispute.status": { $in: ACTIVE_DISPUTES } },
          { disputeStatus: { $in: ACTIVE_DISPUTES } }
        ] },
        { "items.sellerId": sellerId, $or: [
          { "dispute.status": { $in: ACTIVE_DISPUTES } },
          { disputeStatus: { $in: ACTIVE_DISPUTES } }
        ] }
      ]
    }, { projection: { _id: 1 } });

    const unsettledSellerPayout = user.role === "seller" ? await db.collection("orders").findOne({
      $or: [
        { "financial.itemAllocations": { $elemMatch: { sellerId, payoutStatus: { $in: OPEN_PAYOUT_STATES } } } },
        { "financial.allocations.items": { $elemMatch: { sellerId, payoutStatus: { $in: OPEN_PAYOUT_STATES } } } }
      ]
    }, { projection: { _id: 1 } }) : null;

    if (activeClaim || unsettledSellerPayout) {
      const nextReview = new Date(now.getTime() + 7 * 24 * 60 * 60 * 1000);
      await db.collection("users").updateOne(
        { _id: user._id, scheduledDeletionAt: { $lte: now } },
        { $set: {
          scheduledDeletionAt: nextReview,
          purgeDeferredReason: activeClaim ? "active_order_dispute" : "unsettled_seller_payout",
          purgeDeferredAt: now,
          updatedAt: now
        } }
      );
      await db.collection("account_lifecycle_events").insertOne({
        userId: user._id, action: "deletion_purge_deferred",
        reason: activeClaim ? "active_order_dispute" : "unsettled_seller_payout",
        createdAt: now, nextReviewAt: nextReview
      });
      deferred += 1;
      continue;
    }

    const anonymizedEmail = `deleted+${sellerId}@account.invalid`;
    const update = await db.collection("users").updateOne(
      { _id: user._id, deletionRequestedAt: { $type: "date" }, scheduledDeletionAt: { $lte: now }, disabledAt: true },
      {
        $set: {
          firstName: "Deleted",
          surname: "Account",
          email: anonymizedEmail,
          profilePhotoUrl: null,
          passwordHash: "deleted-account",
          role: "buyer",
          sellerStatus: "not_seller",
          deletedAt: now,
          updatedAt: now
        },
        $unset: {
          phone: "", dateOfBirth: "", ghanaCardNumber: "", businessName: "",
          deletionRequestedAt: "", scheduledDeletionAt: "", deactivatedAt: "",
          purgeDeferredReason: "", purgeDeferredAt: ""
        }
      }
    );
    if (update.modifiedCount !== 1) continue;

    await Promise.all([
      db.collection("sessions").deleteMany({ userId: user._id }),
      db.collection("carts").deleteMany({ userId: user._id }),
      db.collection("account_settings").deleteMany({ userId: user._id }),
      db.collection("seller_profiles").deleteMany({ userId: user._id }),
      db.collection("notifications").deleteMany({ recipientId: user._id }),
      db.collection("email_verification_codes").deleteMany({ $or: [{ userId: user._id }, { email: user.email }] }),
      db.collection("password_reset_codes").deleteMany({ email: user.email }),
      db.collection("seller_payout_accounts").deleteMany({ $or: [{ userId: user._id }, { sellerId }] })
    ]);
    await db.collection("account_lifecycle_events").insertOne({
      userId: user._id,
      action: "deletion_purged_personal_data",
      createdAt: now,
      retainedRecords: ["orders", "payments", "financial_ledger", "dispute_and_audit_history"]
    });
    anonymized += 1;
  }

  return NextResponse.json({
    ok: true,
    scanned: candidates.length,
    anonymized,
    deferred,
    at: now.toISOString()
  }, { headers: { "Cache-Control": "no-store" } });
}
