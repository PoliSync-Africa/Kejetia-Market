import { ObjectId } from "mongodb";
import { getJobExpiryDate } from "@/lib/jobs-careers-rules.mjs";

const ALLOWED_PENDING_STATES = ["pending", "initializing", "initialization_unknown"];

function safeText(value, max = 12000) {
  return typeof value === "string" ? value.trim().slice(0, max) : "";
}

function validApplicationMethods(content) {
  const methods = Array.isArray(content?.applicationMethods)
    ? [...new Set(content.applicationMethods.filter(value => ["kejetia", "direct", "external"].includes(String(value))))]
    : [];
  if (!methods.length) return false;
  if (methods.includes("direct")) {
    const email = safeText(content.applicationEmail, 254);
    const phone = safeText(content.applicationPhone, 40);
    if (!(/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email) || phone.length >= 7)) return false;
  }
  if (methods.includes("external")) {
    try { if (new URL(safeText(content.applicationUrl, 1000)).protocol !== "https:") return false; }
    catch { return false; }
  }
  return true;
}

export async function activateVerifiedJobsPayment({ db, client, payment, transaction }) {
  const reference = String(payment?.reference || "");
  if (!reference || transaction?.status !== "success" || transaction?.reference !== reference ||
      Number(transaction?.amount) !== Number(payment.amountSubunit) ||
      String(transaction?.currency || "").toUpperCase() !== "GHS" ||
      String(transaction?.customer?.email || "").trim().toLowerCase() !== String(payment.customerEmail || "").trim().toLowerCase()) {
    throw new Error("JOBS_PAYMENT_VERIFICATION_MISMATCH");
  }
  if (payment.provider !== "paystack" || !Number.isSafeInteger(Number(payment.amountSubunit)) ||
      Number(payment.amountSubunit) <= 0 || String(payment.currency || "").toUpperCase() !== "GHS") {
    throw new Error("JOBS_PAYMENT_RECORD_INVALID");
  }

  await Promise.all([
    db.collection("job_seeker_profiles").createIndex({ ownerId: 1 }, { unique: true, name: "job_seeker_profiles_owner_unique" }),
    db.collection("job_vacancies").createIndex({ sourceDraftId: 1 }, { unique: true, sparse: true, name: "job_vacancies_source_draft_unique" })
  ]);

  const session = client.startSession();
  const verifiedAt = transaction.paid_at && Number.isFinite(Date.parse(transaction.paid_at)) ? new Date(transaction.paid_at) : new Date();
  const expiresAt = getJobExpiryDate(verifiedAt);
  let result = { activated: false, alreadyApplied: false, type: String(payment.type || ""), expiresAt };
  try {
    await session.withTransaction(async () => {
      const payments = db.collection("job_careers_payments");
      const current = await payments.findOne({ _id: payment._id, reference }, { session });
      if (!current) throw new Error("JOBS_PAYMENT_MISSING");
      if (current.status === "verified") {
        result = { activated: false, alreadyApplied: true, type: String(current.type || ""), expiresAt: current.expiresAt instanceof Date ? current.expiresAt : expiresAt };
        return;
      }
      if (!ALLOWED_PENDING_STATES.includes(String(current.status))) throw new Error("JOBS_PAYMENT_STATE_CHANGED");
      if (!["seeker_profile", "hirer_package"].includes(String(current.type))) throw new Error("JOBS_PAYMENT_TYPE_INVALID");

      const ids = Array.isArray(current.draftIds) ? current.draftIds.filter(id => id instanceof ObjectId) : [];
      if (!ids.length || ids.length !== current.draftIds?.length ||
          (current.type === "seeker_profile" && ids.length !== 1) ||
          (current.type === "hirer_package" && ids.length > 2)) throw new Error("JOBS_DRAFTS_CHANGED");

      const drafts = await db.collection("job_drafts").find({
        _id: { $in: ids }, ownerId: current.userId,
        type: current.type === "seeker_profile" ? "seeker_profile" : "vacancy",
        status: "draft", paymentStatus: "unpaid"
      }, { session }).toArray();
      if (drafts.length !== ids.length) throw new Error("JOBS_DRAFTS_CHANGED");

      if (current.type === "seeker_profile") {
        const draft = drafts[0];
        if (safeText(draft.content?.title, 160).length < 2) throw new Error("JOBS_PROFILE_INCOMPLETE");
        await db.collection("job_seeker_profiles").updateOne(
          { ownerId: current.userId },
          { $set: {
            ownerId: current.userId, profile: draft.content, status: "active", paymentStatus: "verified",
            paymentReference: reference, activatedAt: verifiedAt, expiresAt,
            discoverable: draft.content?.discoverable === true, updatedAt: new Date()
          }, $setOnInsert: { createdAt: new Date() } },
          { upsert: true, session }
        );
      } else {
        for (const draft of drafts) {
          const content = draft.content || {};
          const title = safeText(content.title, 160);
          const description = safeText(content.description, 12000);
          if (title.length < 3 || description.length < 20 || !validApplicationMethods(content)) throw new Error("JOBS_VACANCY_INCOMPLETE");
          const now = new Date();
          await db.collection("job_vacancies").updateOne(
            { sourceDraftId: draft._id },
            { $setOnInsert: {
              ownerId: current.userId, sourceDraftId: draft._id, title,
              employerName: safeText(content.employerName, 160),
              employerDescription: safeText(content.employerDescription, 2000),
              location: safeText(content.location, 100),
              workplaceArrangement: ["on-site", "hybrid", "remote"].includes(String(content.workplaceArrangement)) ? content.workplaceArrangement : "on-site",
              employmentType: ["full-time", "part-time", "contract", "temporary", "internship", "volunteer"].includes(String(content.employmentType)) ? content.employmentType : "full-time",
              description, duties: safeText(content.duties, 12000),
              skills: Array.isArray(content.skills) ? content.skills.slice(0, 50) : [],
              qualifications: safeText(content.qualifications, 5000),
              experience: safeText(content.experience, 5000),
              salaryDisclosure: safeText(content.salaryDisclosure, 40) || "not_disclosed",
              applicationMethods: [...new Set(content.applicationMethods.filter(value => ["kejetia", "direct", "external"].includes(String(value))))],
              applicationEmail: content.applicationMethods.includes("direct") ? safeText(content.applicationEmail, 254) : "",
              applicationPhone: content.applicationMethods.includes("direct") ? safeText(content.applicationPhone, 40) : "",
              applicationUrl: content.applicationMethods.includes("external") ? safeText(content.applicationUrl, 1000) : "",
              status: "published", paymentStatus: "verified", paymentReference: reference,
              publishedAt: now, activatedAt: verifiedAt, expiresAt, createdAt: now, updatedAt: now
            } },
            { upsert: true, session }
          );
        }
      }

      const paymentUpdate = await payments.updateOne(
        { _id: current._id, status: { $in: ALLOWED_PENDING_STATES } },
        { $set: {
          status: "verified", providerStatus: "success", verifiedAt, expiresAt,
          providerChannel: safeText(transaction.channel, 40),
          providerTransactionId: transaction.id ?? null,
          reusableAuthorization: transaction.authorization?.reusable === true,
          authorizationCode: transaction.authorization?.reusable === true ? safeText(transaction.authorization.authorization_code, 200) : null,
          updatedAt: new Date()
        } },
        { session }
      );
      if (paymentUpdate.modifiedCount !== 1) throw new Error("JOBS_PAYMENT_STATE_CHANGED");
      const draftsUpdate = await db.collection("job_drafts").updateMany(
        { _id: { $in: drafts.map(draft => draft._id) }, ownerId: current.userId, status: "draft", paymentStatus: "unpaid" },
        { $set: { status: "submitted", paymentStatus: "verified", paymentReference: reference, submittedAt: verifiedAt, updatedAt: new Date() } },
        { session }
      );
      if (draftsUpdate.modifiedCount !== drafts.length) throw new Error("JOBS_DRAFTS_CHANGED");
      await db.collection("notifications").insertOne({
        recipientId: current.userId,
        type: "jobs_careers_payment_verified",
        title: current.type === "seeker_profile" ? "Job-seeker profile activated" : "Vacancy published",
        message: current.type === "seeker_profile" ? "Your job-seeker profile is active for 60 days." : `${drafts.length} vacancy ${drafts.length === 1 ? "has" : "have"} been published for 60 days.`,
        read: false, createdAt: new Date(),
        metadata: { paymentReference: reference, type: current.type, count: drafts.length }
      }, { session });
      result = { activated: true, alreadyApplied: false, type: String(current.type), expiresAt };
    });
    return result;
  } finally {
    await session.endSession();
  }
}
