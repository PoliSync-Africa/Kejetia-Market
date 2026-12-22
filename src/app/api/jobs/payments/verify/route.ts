import { NextResponse } from "next/server";
import { ObjectId } from "mongodb";
import { getCurrentUser } from "@/lib/auth";
import { getDatabase, getMongoClient } from "@/lib/mongodb";
import { getPaystackApiUrl } from "@/lib/paystack-api-url.mjs";
import { readJsonObjectLimited } from "@/lib/limited-json";
import { getJobExpiryDate } from "@/lib/jobs-careers-rules.mjs";

export const dynamic = "force-dynamic";
const NO_STORE = { "Cache-Control": "no-store, private" };

type VerifiedPayload = {
  status?: boolean;
  message?: string;
  data?: {
    status?: string;
    reference?: string;
    amount?: number | string;
    currency?: string;
    customer?: { email?: string };
    paid_at?: string;
    channel?: string;
  };
};

export async function POST(request: Request) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "Sign in to verify Jobs & Careers payment." }, { status: 401, headers: NO_STORE });
  const parsed = await readJsonObjectLimited(request, 4 * 1024);
  if (parsed.kind !== "ok") return NextResponse.json({ error: "Provide the payment reference returned by checkout." }, { status: parsed.kind === "too_large" ? 413 : 400, headers: NO_STORE });
  const reference = typeof parsed.value.reference === "string" ? parsed.value.reference.trim() : "";
  if (!/^jobs-(seeker|hirer)-[a-f0-9]{24}-[a-f0-9]{10}$/i.test(reference)) {
    return NextResponse.json({ error: "Invalid Jobs & Careers payment reference." }, { status: 400, headers: NO_STORE });
  }
  const secret = process.env.PAYSTACK_SECRET_KEY;
  if (!secret) return NextResponse.json({ error: "Payment verification is not configured." }, { status: 503, headers: NO_STORE });
  const db = await getDatabase();
  const payments = db.collection("job_careers_payments");
  const payment = await payments.findOne({ reference, userId: user._id });
  if (!payment) return NextResponse.json({ error: "Payment reference not found for this account." }, { status: 404, headers: NO_STORE });
  if (payment.status === "verified") return NextResponse.json({ ok: true, verified: true, alreadyApplied: true, type: payment.type }, { headers: NO_STORE });
  if (!["pending", "initializing", "initialization_unknown"].includes(String(payment.status))) {
    return NextResponse.json({ error: "This payment is not in a verifiable state. Contact support if you were charged." }, { status: 409, headers: NO_STORE });
  }

  let response: Response;
  let provider: VerifiedPayload | null;
  try {
    response = await fetch(getPaystackApiUrl("/transaction/verify/" + encodeURIComponent(reference)), {
      headers: { Authorization: `Bearer ${secret}` },
      cache: "no-store",
      signal: AbortSignal.timeout(10000)
    });
    provider = await response.json().catch(() => null);
  } catch {
    return NextResponse.json({ error: "Paystack could not be reached. No listing was activated; try verification again." }, { status: 502, headers: NO_STORE });
  }
  const transaction = provider?.data;
  const amount = Number(transaction?.amount);
  if (!response.ok || provider?.status !== true || transaction?.status !== "success" ||
      transaction.reference !== reference || amount !== Number(payment.amountSubunit) ||
      String(transaction.currency || "").toUpperCase() !== "GHS" ||
      String(transaction.customer?.email || "").trim().toLowerCase() !== String(user.email || "").trim().toLowerCase()) {
    if (transaction?.status && transaction.status !== "success") {
      await payments.updateOne({ _id: payment._id, userId: user._id, status: { $in: ["pending", "initializing", "initialization_unknown"] } }, {
        $set: { providerStatus: String(transaction.status).slice(0, 40), lastVerifiedAt: new Date(), updatedAt: new Date() }
      });
    }
    return NextResponse.json({ error: "Paystack has not verified a successful payment matching this reference, amount, currency and account. Nothing was activated." }, { status: 409, headers: NO_STORE });
  }

  await Promise.all([
    db.collection("job_seeker_profiles").createIndex({ ownerId: 1 }, { unique: true, name: "job_seeker_profiles_owner_unique" }),
    db.collection("job_vacancies").createIndex({ sourceDraftId: 1 }, { unique: true, name: "job_vacancies_source_draft_unique" })
  ]);
  const client = await getMongoClient();
  const session = client.startSession();
  let activated = false;
  try {
    await session.withTransaction(async () => {
      const current = await payments.findOne({ _id: payment._id, userId: user._id }, { session });
      if (!current) throw new Error("JOBS_PAYMENT_MISSING");
      if (current.status === "verified") return;
      if (!["pending", "initializing", "initialization_unknown"].includes(String(current.status))) throw new Error("JOBS_PAYMENT_STATE_CHANGED");
      const verifiedAt = transaction?.paid_at && Number.isFinite(Date.parse(transaction.paid_at)) ? new Date(transaction.paid_at) : new Date();
      const expiresAt = getJobExpiryDate(verifiedAt);
      const drafts = await db.collection("job_drafts").find({
        _id: { $in: (Array.isArray(current.draftIds) ? current.draftIds : []).filter((id: unknown) => id instanceof ObjectId) },
        ownerId: user._id,
        type: current.type === "seeker_profile" ? "seeker_profile" : "vacancy",
        status: "draft",
        paymentStatus: "unpaid"
      }, { session }).toArray();
      if (drafts.length !== (Array.isArray(current.draftIds) ? current.draftIds.length : 0) || drafts.length < 1 || drafts.length > (current.type === "hirer_package" ? 2 : 1)) throw new Error("JOBS_DRAFTS_CHANGED");

      if (current.type === "seeker_profile") {
        const draft = drafts[0];
        await db.collection("job_seeker_profiles").updateOne(
          { ownerId: user._id },
          { $set: {
            ownerId: user._id,
            profile: draft.content,
            status: "active",
            paymentStatus: "verified",
            paymentReference: reference,
            activatedAt: verifiedAt,
            expiresAt,
            discoverable: draft.content?.discoverable === true,
            updatedAt: new Date()
          }, $setOnInsert: { createdAt: new Date() } },
          { upsert: true, session }
        );
      } else if (current.type === "hirer_package") {
        for (const draft of drafts) {
          const content = draft.content || {};
          const title = typeof content.title === "string" ? content.title.trim() : "";
          const description = typeof content.description === "string" ? content.description.trim() : "";
          if (title.length < 3 || description.length < 20) throw new Error("JOBS_VACANCY_INCOMPLETE");
          const now = new Date();
          await db.collection("job_vacancies").updateOne(
            { sourceDraftId: draft._id },
            { $setOnInsert: {
              ownerId: user._id,
              sourceDraftId: draft._id,
              title,
              employerName: typeof content.employerName === "string" ? content.employerName.trim().slice(0, 160) : "",
              employerDescription: typeof content.employerDescription === "string" ? content.employerDescription.trim().slice(0, 2000) : "",
              location: typeof content.location === "string" ? content.location.trim().slice(0, 100) : "",
              workplaceArrangement: ["on-site", "hybrid", "remote"].includes(String(content.workplaceArrangement)) ? content.workplaceArrangement : "on-site",
              employmentType: ["full-time", "part-time", "contract", "temporary", "internship", "volunteer"].includes(String(content.employmentType)) ? content.employmentType : "full-time",
              description,
              duties: typeof content.duties === "string" ? content.duties.trim().slice(0, 12000) : "",
              skills: Array.isArray(content.skills) ? content.skills.slice(0, 50) : typeof content.skills === "string" ? content.skills.split(",").map((value: string) => value.trim()).filter(Boolean).slice(0, 50) : [],
              qualifications: typeof content.qualifications === "string" ? content.qualifications.trim().slice(0, 5000) : "",
              experience: typeof content.experience === "string" ? content.experience.trim().slice(0, 5000) : "",
              salaryDisclosure: typeof content.salaryDisclosure === "string" ? content.salaryDisclosure : "not_disclosed",
              applicationMethods: Array.isArray(content.applicationMethods) ? [...new Set(content.applicationMethods.filter((value: unknown) => ["kejetia", "direct", "external"].includes(String(value))))] : ["kejetia"],
              contactExposure: content.showApplicationContact === true,
              applicationEmail: content.showApplicationContact === true && Array.isArray(content.applicationMethods) && content.applicationMethods.includes("direct") && typeof content.applicationEmail === "string" ? content.applicationEmail.trim().slice(0, 254) : "",
              applicationPhone: content.showApplicationContact === true && Array.isArray(content.applicationMethods) && content.applicationMethods.includes("direct") && typeof content.applicationPhone === "string" ? content.applicationPhone.trim().slice(0, 40) : "",
              applicationUrl: Array.isArray(content.applicationMethods) && content.applicationMethods.includes("external") && typeof content.applicationUrl === "string" && /^https:\/\//i.test(content.applicationUrl) ? content.applicationUrl.slice(0, 1000) : "",
              status: "published",
              paymentStatus: "verified",
              paymentReference: reference,
              publishedAt: now,
              activatedAt: verifiedAt,
              expiresAt,
              createdAt: now,
              updatedAt: now
            } },
            { upsert: true, session }
          );
        }
      } else throw new Error("JOBS_PAYMENT_TYPE_INVALID");

      const update = await payments.updateOne(
        { _id: current._id, status: { $in: ["pending", "initializing", "initialization_unknown"] } },
        { $set: { status: "verified", providerStatus: "success", verifiedAt, expiresAt, providerChannel: String(transaction?.channel || "").slice(0, 40), updatedAt: new Date() } },
        { session }
      );
      if (update.modifiedCount !== 1) throw new Error("JOBS_PAYMENT_STATE_CHANGED");
      await db.collection("job_drafts").updateMany(
        { _id: { $in: drafts.map(draft => draft._id) }, ownerId: user._id, status: "draft" },
        { $set: { status: "submitted", paymentStatus: "verified", paymentReference: reference, submittedAt: verifiedAt, updatedAt: new Date() } },
        { session }
      );
      await db.collection("notifications").insertOne({
        recipientId: user._id,
        type: "jobs_careers_payment_verified",
        title: current.type === "seeker_profile" ? "Job-seeker profile activated" : "Vacancy published",
        message: current.type === "seeker_profile" ? "Your job-seeker profile is active for 60 days." : `${drafts.length} vacancy ${drafts.length === 1 ? "has" : "have"} been published for 60 days.`,
        read: false,
        createdAt: new Date(),
        metadata: { paymentReference: reference, type: current.type, count: drafts.length }
      }, { session });
      activated = true;
    });
  } catch (error) {
    const code = error instanceof Error ? error.message : "";
    if (code === "JOBS_DRAFTS_CHANGED" || code === "JOBS_VACANCY_INCOMPLETE") {
      return NextResponse.json({ error: "Payment was verified, but the saved draft could not be activated. Contact support with reference " + reference + "; do not pay again.", paymentVerified: true, reference }, { status: 409, headers: NO_STORE });
    }
    if (code === "JOBS_PAYMENT_STATE_CHANGED") {
      const current = await payments.findOne({ reference, userId: user._id });
      if (current?.status === "verified") return NextResponse.json({ ok: true, verified: true, alreadyApplied: true, type: current.type }, { headers: NO_STORE });
    }
    throw error;
  } finally {
    await session.endSession();
  }
  return NextResponse.json({ ok: true, verified: true, activated, type: payment.type, expiresAt: getJobExpiryDate(transaction?.paid_at && Number.isFinite(Date.parse(transaction.paid_at)) ? new Date(transaction.paid_at) : new Date()).toISOString() }, { headers: NO_STORE });
}
