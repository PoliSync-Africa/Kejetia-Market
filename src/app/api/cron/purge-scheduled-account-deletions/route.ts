import { timingSafeEqual } from "node:crypto";
import { NextResponse } from "next/server";
import { DeleteObjectCommand, S3Client } from "@aws-sdk/client-s3";
import type { ObjectId } from "mongodb";
import { getDatabase } from "@/lib/mongodb";
import { collectComplaintEvidenceKeys, collectPrivateSellerDocumentKeys } from "@/lib/seller-private-document-keys.mjs";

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

async function deferScheduledDeletion(
  db: Awaited<ReturnType<typeof getDatabase>>,
  userId: ObjectId,
  now: Date,
  reason: string,
) {
  const nextReview = new Date(now.getTime() + 7 * 24 * 60 * 60 * 1000);
  await db.collection("users").updateOne(
    { _id: userId, deletionRequestedAt: { $type: "date" }, scheduledDeletionAt: { $lte: now }, disabledAt: true },
    { $set: {
      scheduledDeletionAt: nextReview,
      purgeDeferredReason: reason,
      purgeDeferredAt: now,
      updatedAt: now
    } }
  );
  await db.collection("account_lifecycle_events").insertOne({
    userId, action: "deletion_purge_deferred", reason,
    createdAt: now, nextReviewAt: nextReview
  });
}

export async function POST(request: Request) {
  if (!process.env.CRON_SECRET) return NextResponse.json({ error: "Scheduled account cleanup is not configured." }, { status: 503 });
  if (!authorized(request)) return NextResponse.json({ error: "Unauthorized." }, { status: 401 });
  const db = await getDatabase();
  const now = new Date();
  // Only ordinary marketplace accounts may enter the anonymization pipeline.
  // Privileged and legacy administrator roles are excluded at selection time,
  // not merely reset after personal data has been deleted.
  const candidates = await db.collection("users").find({
    role: { $in: ["buyer", "seller"] },
    deletionRequestedAt: { $type: "date" },
    scheduledDeletionAt: { $lte: now },
    disabledAt: true
  }).sort({ scheduledDeletionAt: 1 }).limit(100).toArray();

  let anonymized = 0;
  let deferred = 0;
  for (const user of candidates) {
    const sellerId = user._id.toString();
    if (process.env.KEJETIA_OFFICIAL_EMPLOYER_USER_ID && sellerId === process.env.KEJETIA_OFFICIAL_EMPLOYER_USER_ID) {
      await deferScheduledDeletion(db, user._id, now, "protected_official_employer_account");
      continue;
    }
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
      await deferScheduledDeletion(
        db,
        user._id,
        now,
        activeClaim ? "active_order_dispute" : "unsettled_seller_payout",
      );
      deferred += 1;
      continue;
    }

    // Read private object keys while the seller profile still exists. If older
    // records contain unscoped legacy keys, retain the profile and defer: deleting
    // a key without proving account ownership could erase another seller's KYC.
    const sellerProfile = await db.collection("seller_profiles").findOne(
      { userId: user._id },
      { projection: {
        ghanaCardFrontKey: 1,
        ghanaCardBackKey: 1,
        passportPhotoKey: 1,
        businessDocumentKeys: 1,
        identityDocumentKeys: 1,
        identityDocuments: 1,
      } }
    );
    const documentKeys = collectPrivateSellerDocumentKeys(sellerProfile, sellerId);
    const cvFiles = await db.collection("job_cv_files").find(
      { ownerId: user._id },
      { projection: { objectKey: 1, ownerId: 1 } }
    ).toArray();
    const cvKeys: string[] = [];
    const expectedCvPrefix = "jobs-cv/" + sellerId + "/";
    const unsafeCvKey = cvFiles.some(file => {
      if (typeof file.objectKey !== "string" || !file.objectKey.startsWith(expectedCvPrefix)) return true;
      cvKeys.push(file.objectKey);
      return false;
    });

    if (documentKeys.unsafeKeys.length > 0 || unsafeCvKey) {
      await deferScheduledDeletion(db, user._id, now, unsafeCvKey ? "private_cv_key_unscoped" : "private_document_key_unscoped");
      deferred += 1;
      continue;
    }

    // Complaint photos this person uploaded are private files too: remove them
    // and drop the references so no dangling key stays on the complaint record.
    const filedComplaints = await db.collection("user_complaints").find(
      { reporterId: user._id, "evidenceKeys.0": { $exists: true } },
      { projection: { evidenceKeys: 1 } }
    ).toArray();
    const evidenceKeys = collectComplaintEvidenceKeys(filedComplaints, sellerId);
    const privateKeys = [...new Set([...documentKeys.keys, ...evidenceKeys, ...cvKeys])];

    if (privateKeys.length > 0) {
      const bucket = process.env.R2_PRIVATE_BUCKET_NAME;
      const endpoint = process.env.R2_ENDPOINT;
      const accessKeyId = process.env.R2_ACCESS_KEY_ID;
      const secretAccessKey = process.env.R2_SECRET_ACCESS_KEY;

      if (!bucket || !endpoint || !accessKeyId || !secretAccessKey) {
        await deferScheduledDeletion(db, user._id, now, "private_document_storage_not_configured");
        deferred += 1;
        continue;
      }

      const storageClient = new S3Client({
        region: "auto",
        endpoint,
        credentials: { accessKeyId, secretAccessKey },
      });
      let storageDeletionFailed = false;
      try {
        const results = await Promise.allSettled(
          privateKeys.map((Key) =>
            storageClient.send(new DeleteObjectCommand({ Bucket: bucket, Key }))
          )
        );
        storageDeletionFailed = results.some((result) => result.status === "rejected");
      } catch {
        storageDeletionFailed = true;
      } finally {
        storageClient.destroy();
      }

      if (storageDeletionFailed) {
        await deferScheduledDeletion(db, user._id, now, "private_document_deletion_failed");
        deferred += 1;
        continue;
      }
      if (evidenceKeys.length > 0) {
        await db.collection("user_complaints").updateMany(
          { reporterId: user._id },
          { $set: { evidenceKeys: [], evidenceRemovedAt: now } }
        );
      }
      if (cvFiles.length > 0) {
        await db.collection("job_cv_files").deleteMany({ ownerId: user._id });
      }
    }

    // Remove Jobs & Careers private records before anonymizing the account. If any
    // delete fails, the account remains scheduled and the next run can retry safely.
    await Promise.all([
      db.collection("job_drafts").deleteMany({ ownerId: user._id }),
      db.collection("job_seeker_profiles").deleteMany({ ownerId: user._id }),
      db.collection("job_vacancies").deleteMany({ ownerId: user._id }),
      db.collection("job_applications").deleteMany({ $or: [{ applicantId: user._id }, { employerId: user._id }] }),
      db.collection("job_careers_checkout_locks").deleteMany({ _id: user._id })
    ]);

    const anonymizedEmail = `deleted+${sellerId}@account.invalid`;
    const update = await db.collection("users").updateOne(
      { _id: user._id, role: { $in: ["buyer", "seller"] }, deletionRequestedAt: { $type: "date" }, scheduledDeletionAt: { $lte: now }, disabledAt: true },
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

    const conversations = await db.collection("seller_conversations").find(
      { participantIds: user._id },
      { projection: { _id: 1 } }
    ).toArray();
    const conversationIds = conversations.map(conversation => conversation._id);
    const conversationLinks = conversationIds.map(id => "/messages?conversationId=" + id.toString());

    await Promise.all([
      db.collection("seller_messages").deleteMany({ $or: [
        { senderId: user._id }, { recipientId: user._id }, { conversationId: { $in: conversationIds } }
      ] }),
      db.collection("seller_conversations").deleteMany({ participantIds: user._id }),
      db.collection("sessions").deleteMany({ userId: user._id }),
      db.collection("carts").deleteMany({ userId: user._id }),
      db.collection("account_settings").deleteMany({ userId: user._id }),
      db.collection("seller_profiles").deleteMany({ userId: user._id }),
      db.collection("notifications").deleteMany({ $or: [{ recipientId: user._id }, { type: "seller_message", link: { $in: conversationLinks } }] }),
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
