import { timingSafeEqual } from "node:crypto";
import { NextResponse } from "next/server";
import { ObjectId, type Db, type Document, type MongoClient } from "mongodb";
import { getDatabase, getMongoClient } from "@/lib/mongodb";
import { getPaystackApiUrl } from "@/lib/paystack-api-url.mjs";
import { makeReference } from "@/lib/payments";
import { activateVerifiedJobsPayment } from "@/lib/jobs-careers-activation.mjs";
import { JOBS_CAREERS_PRICING } from "@/lib/jobs-careers-rules.mjs";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";
const NO_STORE = { "Cache-Control": "no-store" };
const PENDING = ["initializing", "initialization_unknown", "pending"];
type RenewalClaim = { _id: ObjectId; key?: string; paymentReference?: string; status?: string; [key: string]: unknown };
type JobsPayment = { _id: ObjectId; reference: string; userId: ObjectId; customerEmail: string; amountSubunit: number; type: string; status: string; autoRenewal?: boolean; renewalTargetIds?: ObjectId[]; [key: string]: unknown };
type PaystackChargeResponse = {
  status?: boolean;
  message?: string;
  data?: { status?: string; reference?: string; amount?: string | number; currency?: string; customer?: { email?: string } };
};

function authorised(request: Request) {
  const secret = process.env.CRON_SECRET?.trim() || "";
  const header = request.headers.get("authorization") || "";
  const token = header.startsWith("Bearer ") ? header.slice(7).trim() : "";
  const expected = Buffer.from(secret);
  const supplied = Buffer.from(token);
  return Boolean(secret) && header.startsWith("Bearer ") && expected.length === supplied.length && timingSafeEqual(expected, supplied);
}

async function notify(db: Db, ownerId: ObjectId, title: string, message: string, reference: string) {
  await db.collection("notifications").insertOne({
    recipientId: ownerId, type: "jobs_careers_auto_renewal_failed", title, message,
    read: false, createdAt: new Date(), metadata: { paymentReference: reference }
  });
}

async function verifyRenewal({ db, client, payment, claim }: { db: Db; client: MongoClient; payment: JobsPayment; claim: RenewalClaim }) {
  const secret = process.env.PAYSTACK_SECRET_KEY;
  if (!secret) throw new Error("PAYSTACK_NOT_CONFIGURED");
  const response = await fetch(getPaystackApiUrl("/transaction/verify/" + encodeURIComponent(payment.reference)), {
    headers: { Authorization: "Bearer " + secret }, cache: "no-store", signal: AbortSignal.timeout(10000)
  });
  const payload = await response.json().catch(() => null);
  if (!response.ok || payload?.status !== true || !payload?.data) {
    await db.collection("job_careers_auto_renewal_claims").updateOne({ _id: claim._id }, { $set: { status: "unknown", updatedAt: new Date() } });
    return "unknown";
  }
  const transaction = payload.data;
  if (transaction.status === "success") {
    const matches = transaction.reference === payment.reference &&
      Number(transaction.amount) === Number(payment.amountSubunit) &&
      String(transaction.currency || "").toUpperCase() === "GHS" &&
      String(transaction.customer?.email || "").trim().toLowerCase() === String(payment.customerEmail || "").trim().toLowerCase();
    if (!matches) {
      await db.collection("job_careers_payments").updateOne({ _id: payment._id }, { $set: { status: "manual_review", providerStatus: "auto_renewal_details_mismatch", updatedAt: new Date() } });
      await db.collection("payment_reconciliation").updateOne(
        { reference: payment.reference, provider: "paystack" },
        { $setOnInsert: { reference: payment.reference, provider: "paystack", reason: "jobs_careers_auto_renewal_details_mismatch", status: "manual_review", detectedAt: new Date(), userId: payment.userId } },
        { upsert: true }
      );
      await db.collection("job_careers_auto_renewal_claims").updateOne({ _id: claim._id }, { $set: { status: "manual_review", updatedAt: new Date() } });
      return "manual_review";
    }
    await db.collection("job_careers_payments").updateOne({ _id: payment._id, status: { $in: PENDING } }, { $set: { status: "pending", providerStatus: "success", updatedAt: new Date() } });
    const currentPayment = await db.collection("job_careers_payments").findOne({ _id: payment._id }) as JobsPayment | null;
    if (!currentPayment) throw new Error("JOBS_PAYMENT_MISSING");
    if (currentPayment.status === "verified") {
      await db.collection("job_careers_auto_renewal_claims").updateOne({ _id: claim._id }, { $set: { status: "success", completedAt: new Date(), updatedAt: new Date() } });
      return "success";
    }
    if (!PENDING.includes(currentPayment.status)) {
      await db.collection("job_careers_auto_renewal_claims").updateOne({ _id: claim._id }, { $set: { status: "manual_review", updatedAt: new Date() } });
      return "manual_review";
    }
    await activateVerifiedJobsPayment({ db, client, payment: currentPayment, transaction });
    await db.collection("job_careers_auto_renewal_claims").updateOne({ _id: claim._id }, { $set: { status: "success", completedAt: new Date(), updatedAt: new Date() } });
    return "success";
  }
  if (["failed", "abandoned"].includes(String(transaction.status).toLowerCase())) {
    const currentPayment = await db.collection("job_careers_payments").findOne({ _id: payment._id }) as JobsPayment | null;
    if (currentPayment?.status === "verified") {
      await db.collection("job_careers_auto_renewal_claims").updateOne({ _id: claim._id }, { $set: { status: "success", completedAt: new Date(), updatedAt: new Date() } });
      return "success";
    }
    await db.collection("job_careers_payments").updateOne({ _id: payment._id, status: { $in: PENDING } }, {
      $set: { status: "failed", providerStatus: String(transaction.status).toLowerCase(), updatedAt: new Date() },
      $unset: { authorizationCode: "", customerEmail: "" }
    });
    await db.collection("job_careers_auto_renewal_claims").updateOne({ _id: claim._id }, { $set: { status: "failed", completedAt: new Date(), updatedAt: new Date() } });
    await notify(db, payment.userId, "Automatic renewal was not completed", "Your Jobs & Careers automatic renewal could not be completed. Your listing will expire on its scheduled date unless you renew manually. Do not assume a renewal succeeded.", payment.reference);
    return "failed";
  }
  await db.collection("job_careers_payments").updateOne({ _id: payment._id, status: { $in: PENDING } }, { $set: { status: "pending", providerStatus: String(transaction.status || "pending"), updatedAt: new Date() } });
  await db.collection("job_careers_auto_renewal_claims").updateOne({ _id: claim._id }, { $set: { status: "pending", updatedAt: new Date() } });
  return "pending";
}

async function runAutoRenewal(request: Request) {
  if (!authorised(request)) return NextResponse.json({ error: "Unauthorized." }, { status: 401, headers: NO_STORE });
  const paystackSecret = process.env.PAYSTACK_SECRET_KEY;
  if (!paystackSecret) return NextResponse.json({ error: "Paystack is not configured." }, { status: 503, headers: NO_STORE });
  const db = await getDatabase();
  const client = await getMongoClient();
  const claims = db.collection("job_careers_auto_renewal_claims");
  await db.collection("job_careers_payments").createIndex({ reference: 1 }, { unique: true, name: "job_careers_payment_reference_unique" });
  await claims.createIndex({ key: 1 }, { unique: true, name: "job_careers_auto_renewal_key_unique" });
  const stats = { renewedProfiles: 0, renewedVacancies: 0, attempted: 0, failed: 0, pending: 0, manualReview: 0 };

  // Verify outstanding references only; never submit a second charge when a prior
  // request has an ambiguous network result.
  const outstanding = await claims.find({ status: { $in: ["initializing", "unknown", "pending"] } }).sort({ createdAt: 1 }).limit(100).toArray() as RenewalClaim[];
  for (const claim of outstanding) {
    const payment = await db.collection("job_careers_payments").findOne({ reference: claim.paymentReference }) as JobsPayment | null;
    if (!payment) {
      await claims.updateOne({ _id: claim._id }, { $set: { status: "manual_review", updatedAt: new Date() } });
      stats.manualReview++;
      continue;
    }
    if (payment.status === "verified") {
      await claims.updateOne({ _id: claim._id }, { $set: { status: "success", completedAt: new Date(), updatedAt: new Date() } });
      continue;
    }
    try {
      const result = await verifyRenewal({ db, client, payment, claim });
      if (result === "success") {
        if (payment.type === "seeker_profile") stats.renewedProfiles++;
        else stats.renewedVacancies += Array.isArray(payment.renewalTargetIds) ? payment.renewalTargetIds.length : 0;
      } else if (result === "failed") stats.failed++;
      else if (result === "manual_review") stats.manualReview++;
      else stats.pending++;
    } catch (error) {
      const code = error instanceof Error ? error.message : "";
      if (["JOBS_RENEWAL_TARGET_CHANGED", "JOBS_RENEWAL_TARGET_INVALID", "JOBS_RENEWAL_AUTHORIZATION_MISSING"].includes(code)) {
        await db.collection("job_careers_payments").updateOne({ _id: payment._id }, { $set: { status: "manual_review", providerStatus: code, updatedAt: new Date() } });
        await db.collection("payment_reconciliation").updateOne(
          { reference: payment.reference, provider: "paystack" },
          { $setOnInsert: { reference: payment.reference, provider: "paystack", reason: "jobs_careers_auto_renewal_activation_blocked", status: "manual_review", detectedAt: new Date(), userId: payment.userId } },
          { upsert: true }
        );
        await claims.updateOne({ _id: claim._id }, { $set: { status: "manual_review", updatedAt: new Date() } });
        stats.manualReview++;
      } else {
        const current = await db.collection("job_careers_payments").findOne({ _id: payment._id });
        if (current?.status === "verified") await claims.updateOne({ _id: claim._id }, { $set: { status: "success", completedAt: new Date(), updatedAt: new Date() } });
        else {
          await claims.updateOne({ _id: claim._id }, { $set: { status: "unknown", updatedAt: new Date() } });
          stats.pending++;
        }
      }
    }
  }

  if (!JOBS_CAREERS_PRICING.feesEnabled) {
    return NextResponse.json({ ...stats, skipped: true, reason: "Jobs & Careers is free; no new automatic charges are permitted." }, { headers: NO_STORE });
  }

  const now = new Date();
  // Recover missed daily runs by charging only still-active listings due within the next 7 days.
  const end = new Date(now.getTime() + 7 * 24 * 60 * 60 * 1000);
  const profiles = await db.collection("job_seeker_profiles").find({
    status: "active", paymentStatus: "verified", autoRenewEnabled: true,
    authorizationCode: { $type: "string", $ne: "" }, customerEmail: { $type: "string", $ne: "" },
    expiresAt: { $gt: now, $lte: end }
  }).limit(500).toArray();

  const vacancyRows = await db.collection("job_vacancies").find({
    status: "published", paymentStatus: "verified", autoRenewEnabled: true,
    authorizationCode: { $type: "string", $ne: "" }, customerEmail: { $type: "string", $ne: "" },
    paymentReference: { $type: "string" }, expiresAt: { $gt: now, $lte: end }
  }).limit(1000).toArray();

  const tasks: Array<{ type: "seeker_profile" | "hirer_package"; ownerId: ObjectId; customerEmail: string; authorizationCode: string; targetIds: ObjectId[]; oldExpiry: Date; sourceReference: string }> = [];
  for (const profile of profiles) {
    if (!(profile.expiresAt instanceof Date)) continue;
    tasks.push({ type: "seeker_profile", ownerId: profile.ownerId, customerEmail: String(profile.customerEmail), authorizationCode: String(profile.authorizationCode), targetIds: [profile._id], oldExpiry: profile.expiresAt, sourceReference: String(profile.paymentReference || "") });
  }
  const groups = new Map<string, typeof tasks[number]>();
  for (const vacancy of vacancyRows) {
    if (!(vacancy.expiresAt instanceof Date) || !(vacancy.ownerId instanceof ObjectId)) continue;
    const key = [String(vacancy.ownerId), String(vacancy.paymentReference), vacancy.expiresAt.getTime(), String(vacancy.authorizationCode)].join(":");
    const existing = groups.get(key);
    if (existing) existing.targetIds.push(vacancy._id);
    else groups.set(key, { type: "hirer_package", ownerId: vacancy.ownerId, customerEmail: String(vacancy.customerEmail), authorizationCode: String(vacancy.authorizationCode), targetIds: [vacancy._id], oldExpiry: vacancy.expiresAt, sourceReference: String(vacancy.paymentReference || "") });
  }
  tasks.push(...groups.values());

  for (const task of tasks) {
    if (!task.customerEmail || !task.authorizationCode || task.targetIds.length < 1 || task.targetIds.length > 2) continue;
    const key = task.type + ":" + String(task.ownerId) + ":" + task.targetIds.map(String).sort().join(",") + ":" + task.oldExpiry.getTime() + ":" + task.sourceReference;
    let claim: RenewalClaim | null = null;
    try {
      const inserted = await claims.insertOne({
        key, type: task.type, ownerId: task.ownerId, targetIds: task.targetIds,
        sourceReference: task.sourceReference, expiresAt: task.oldExpiry,
        status: "initializing", createdAt: new Date(), updatedAt: new Date()
      });
      claim = { _id: inserted.insertedId, key };
    } catch (error) {
      if (error && typeof error === "object" && "code" in error && error.code === 11000) continue;
      throw error;
    }
    if (!claim) continue;
    // Re-check consent immediately before charging so an opt-out that happened
    // after the initial candidate scan prevents a new charge from being sent.
    const stillEnabled = task.type === "seeker_profile"
      ? await db.collection("job_seeker_profiles").findOne({ _id: task.targetIds[0], ownerId: task.ownerId, status: "active", expiresAt: task.oldExpiry, autoRenewEnabled: true, authorizationCode: task.authorizationCode })
      : await db.collection("job_vacancies").countDocuments({ _id: { $in: task.targetIds }, ownerId: task.ownerId, status: "published", expiresAt: task.oldExpiry, autoRenewEnabled: true, authorizationCode: task.authorizationCode });
    if (!stillEnabled || (task.type === "hirer_package" && stillEnabled !== task.targetIds.length)) {
      await claims.updateOne({ _id: claim._id }, { $set: { status: "cancelled", completedAt: new Date(), updatedAt: new Date() } });
      stats.attempted++;
      continue;
    }
    stats.attempted++;
    const reference = makeReference(task.type === "seeker_profile" ? "jobs-seeker" : "jobs-hirer", task.ownerId);
    const amountGhs = task.type === "seeker_profile" ? 30 : 50;
    const payment = {
      reference, userId: task.ownerId, customerEmail: task.customerEmail,
      type: task.type, draftIds: [], renewalTargetIds: task.targetIds,
      renewalFromExpiresAt: task.oldExpiry, autoRenewal: true, autoRenewRequested: true,
      autoRenewEnabled: true, authorizationCode: task.authorizationCode,
      amountGhs, amountSubunit: amountGhs * 100, currency: "GHS", provider: "paystack",
      status: "initializing", createdAt: new Date(), updatedAt: new Date()
    };
    let insertedPaymentId: ObjectId | null = null;
    try {
      const insertedPayment = await db.collection("job_careers_payments").insertOne(payment);
      insertedPaymentId = insertedPayment.insertedId;
      await claims.updateOne({ _id: claim._id }, { $set: { paymentReference: reference, paymentId: insertedPayment.insertedId, updatedAt: new Date() } });
    } catch {
      await claims.updateOne({ _id: claim._id }, { $set: { status: "manual_review", updatedAt: new Date() } });
      stats.manualReview++;
      continue;
    }
    if (!insertedPaymentId) continue;

    let response: Response;
    let payload: PaystackChargeResponse | null = null;
    try {
      response = await fetch(getPaystackApiUrl("/transaction/charge_authorization"), {
        method: "POST",
        headers: { Authorization: "Bearer " + paystackSecret, "Content-Type": "application/json" },
        cache: "no-store",
        signal: AbortSignal.timeout(12000),
        body: JSON.stringify({
          authorization_code: task.authorizationCode,
          email: task.customerEmail,
          amount: amountGhs * 100,
          currency: "GHS",
          reference,
          metadata: { purpose: "jobs_careers_auto_renewal", targetType: task.type, targetIds: task.targetIds.map(String), expiresAt: task.oldExpiry.toISOString() }
        })
      });
      payload = await response.json().catch(() => null) as PaystackChargeResponse | null;
    } catch {
      await db.collection("job_careers_payments").updateOne({ _id: insertedPaymentId }, { $set: { status: "initialization_unknown", providerStatus: "network_unknown", updatedAt: new Date() } });
      await claims.updateOne({ _id: claim._id }, { $set: { status: "unknown", updatedAt: new Date() } });
      stats.pending++;
      continue;
    }
    if (!response.ok || payload?.status !== true || !payload?.data) {
      await db.collection("job_careers_payments").updateOne({ _id: insertedPaymentId }, { $set: { status: "failed", providerStatus: "charge_authorization_rejected", updatedAt: new Date() }, $unset: { authorizationCode: "", customerEmail: "" } });
      await claims.updateOne({ _id: claim._id }, { $set: { status: "failed", completedAt: new Date(), updatedAt: new Date() } });
      await notify(db, task.ownerId, "Automatic renewal was not completed", "Paystack could not complete your Jobs & Careers automatic renewal. Your listing will expire on its scheduled date unless you renew manually.", reference);
      stats.failed++;
      continue;
    }
    await db.collection("job_careers_payments").updateOne({ _id: insertedPaymentId, status: "initializing" }, { $set: { status: "pending", providerStatus: String(payload.data.status || "pending"), updatedAt: new Date() } });
    try {
      const currentPayment = await db.collection("job_careers_payments").findOne({ _id: insertedPaymentId }) as JobsPayment | null;
      if (!currentPayment) throw new Error("JOBS_PAYMENT_MISSING");
      const result = await verifyRenewal({ db, client, payment: currentPayment, claim });
      if (result === "success") {
        if (task.type === "seeker_profile") stats.renewedProfiles++;
        else stats.renewedVacancies += task.targetIds.length;
      } else if (result === "failed") stats.failed++;
      else if (result === "manual_review") stats.manualReview++;
      else stats.pending++;
    } catch (error) {
      const code = error instanceof Error ? error.message : "";
      if (["JOBS_RENEWAL_TARGET_CHANGED", "JOBS_RENEWAL_TARGET_INVALID", "JOBS_RENEWAL_AUTHORIZATION_MISSING"].includes(code)) {
        await db.collection("job_careers_payments").updateOne({ _id: insertedPaymentId }, { $set: { status: "manual_review", providerStatus: code, updatedAt: new Date() } });
        await db.collection("payment_reconciliation").updateOne(
          { reference, provider: "paystack" },
          { $setOnInsert: { reference, provider: "paystack", reason: "jobs_careers_auto_renewal_activation_blocked", status: "manual_review", detectedAt: new Date(), userId: task.ownerId } },
          { upsert: true }
        );
        await claims.updateOne({ _id: claim._id }, { $set: { status: "manual_review", updatedAt: new Date() } });
        stats.manualReview++;
      } else {
        const current = await db.collection("job_careers_payments").findOne({ _id: insertedPaymentId });
        if (current?.status === "verified") await claims.updateOne({ _id: claim._id }, { $set: { status: "success", completedAt: new Date(), updatedAt: new Date() } });
        else {
          await claims.updateOne({ _id: claim._id }, { $set: { status: "unknown", updatedAt: new Date() } });
          stats.pending++;
        }
      }
    }
  }
  return NextResponse.json({ ok: true, ...stats }, { headers: NO_STORE });
}

export async function GET(request: Request) { return runAutoRenewal(request); }
export async function POST(request: Request) { return runAutoRenewal(request); }
