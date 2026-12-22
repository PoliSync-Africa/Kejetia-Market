import { ObjectId } from "mongodb";
import { getJobExpiryDate } from "./jobs-careers-rules.mjs";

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

function objectIds(values) {
  return Array.isArray(values) && values.every(value => value instanceof ObjectId) ? values : [];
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

  const session = client.startSession();
  const verifiedAt = transaction.paid_at && Number.isFinite(Date.parse(transaction.paid_at)) ? new Date(transaction.paid_at) : new Date();
  let expiresAt = getJobExpiryDate(verifiedAt);
  let result = { activated: false, alreadyApplied: false, type: String(payment.type || ""), expiresAt, autoRenewRequested: false, autoRenewEnabled: false };

  try {
    await session.withTransaction(async () => {
      const payments = db.collection("job_careers_payments");
      const current = await payments.findOne({ _id: payment._id, reference }, { session });
      if (!current) throw new Error("JOBS_PAYMENT_MISSING");
      if (current.status === "verified") {
        result = {
          activated: false, alreadyApplied: true, type: String(current.type || ""),
          expiresAt: current.expiresAt instanceof Date ? current.expiresAt : expiresAt,
          autoRenewRequested: current.autoRenewRequested === true,
          autoRenewEnabled: current.autoRenewEnabled === true
        };
        return;
      }
      if (!ALLOWED_PENDING_STATES.includes(String(current.status))) throw new Error("JOBS_PAYMENT_STATE_CHANGED");
      if (!["seeker_profile", "hirer_package"].includes(String(current.type))) throw new Error("JOBS_PAYMENT_TYPE_INVALID");
      const expectedAmount = current.type === "seeker_profile" ? 3000 : 5000;
      if (Number(current.amountSubunit) !== expectedAmount) throw new Error("JOBS_PAYMENT_RECORD_INVALID");

      const isRenewal = current.autoRenewal === true;
      let autoRenewEnabled = false;
      let authorizationCode = null;
      if (isRenewal) {
        authorizationCode = safeText(current.authorizationCode, 200);
        autoRenewEnabled = current.autoRenewEnabled === true && authorizationCode.length > 0;
        if (!autoRenewEnabled) throw new Error("JOBS_RENEWAL_AUTHORIZATION_MISSING");
      } else {
        const returnedAuthorization = safeText(transaction.authorization?.authorization_code, 200);
        autoRenewEnabled = current.autoRenewRequested === true &&
          transaction.authorization?.reusable === true && returnedAuthorization.length > 0;
        authorizationCode = autoRenewEnabled ? returnedAuthorization : null;
      }

      const renewalTargetIds = objectIds(current.renewalTargetIds);
      const oldExpiry = current.renewalFromExpiresAt instanceof Date ? current.renewalFromExpiresAt : null;
      let drafts = [];

      if (isRenewal) {
        if (!oldExpiry || renewalTargetIds.length < 1 || renewalTargetIds.length > 2 ||
            (current.type === "seeker_profile" && renewalTargetIds.length !== 1)) {
          throw new Error("JOBS_RENEWAL_TARGET_INVALID");
        }
        expiresAt = getJobExpiryDate(oldExpiry);
        if (current.type === "seeker_profile") {
          const profile = await db.collection("job_seeker_profiles").findOne({
            _id: renewalTargetIds[0], ownerId: current.userId, status: "active",
            paymentStatus: "verified", expiresAt: oldExpiry
          }, { session, projection: { _id: 1, autoRenewEnabled: 1 } });
          if (!profile) throw new Error("JOBS_RENEWAL_TARGET_CHANGED");
          autoRenewEnabled = autoRenewEnabled && profile.autoRenewEnabled === true;
          if (!autoRenewEnabled) authorizationCode = null;
          const updated = await db.collection("job_seeker_profiles").updateOne({
            _id: profile._id, ownerId: current.userId, status: "active",
            paymentStatus: "verified", expiresAt: oldExpiry
          }, {
            $set: { expiresAt, paymentReference: reference, lastAutoRenewalAt: verifiedAt, updatedAt: new Date() },
            $unset: { expiryNoticeSentAt: "", expiryNoticeClaimedAt: "" }
          }, { session });
          if (updated.modifiedCount !== 1) throw new Error("JOBS_RENEWAL_TARGET_CHANGED");
        } else {
          const targets = await db.collection("job_vacancies").find({
            _id: { $in: renewalTargetIds }, ownerId: current.userId,
            status: "published", paymentStatus: "verified", expiresAt: oldExpiry
          }, { session, projection: { _id: 1, autoRenewEnabled: 1 } }).toArray();
          if (targets.length !== renewalTargetIds.length) throw new Error("JOBS_RENEWAL_TARGET_CHANGED");
          autoRenewEnabled = autoRenewEnabled && targets.every(target => target.autoRenewEnabled === true);
          if (!autoRenewEnabled) authorizationCode = null;
          const updated = await db.collection("job_vacancies").updateMany({
            _id: { $in: renewalTargetIds }, ownerId: current.userId,
            status: "published", paymentStatus: "verified", expiresAt: oldExpiry
          }, {
            $set: { expiresAt, paymentReference: reference, lastAutoRenewalAt: verifiedAt, updatedAt: new Date() },
            $unset: { expiryNoticeSentAt: "", expiryNoticeClaimedAt: "" }
          }, { session });
          if (updated.modifiedCount !== renewalTargetIds.length) throw new Error("JOBS_RENEWAL_TARGET_CHANGED");
        }
      } else {
        const ids = objectIds(current.draftIds);
        if (!ids.length || ids.length !== current.draftIds?.length ||
            (current.type === "seeker_profile" && ids.length !== 1) ||
            (current.type === "hirer_package" && ids.length > 2)) throw new Error("JOBS_DRAFTS_CHANGED");
        drafts = await db.collection("job_drafts").find({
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
              discoverable: draft.content?.discoverable === true,
              autoRenewEnabled, autoRenewStatus: autoRenewEnabled ? "enabled" : "manual",
              authorizationCode, customerEmail: autoRenewEnabled ? current.customerEmail : null,
              updatedAt: new Date()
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
                salaryDisclosure: ["disclosed", "range", "not_disclosed"].includes(String(content.salaryDisclosure)) ? content.salaryDisclosure : "not_disclosed",
                ...(Number.isFinite(Number(content.salaryMin)) && content.salaryMin !== "" ? { salaryMin: Number(content.salaryMin) } : {}),
                ...(Number.isFinite(Number(content.salaryMax)) && content.salaryMax !== "" ? { salaryMax: Number(content.salaryMax) } : {}),
                applicationMethods: [...new Set(content.applicationMethods.filter(value => ["kejetia", "direct", "external"].includes(String(value))))],
                applicationEmail: content.applicationMethods.includes("direct") ? safeText(content.applicationEmail, 254) : "",
                applicationPhone: content.applicationMethods.includes("direct") ? safeText(content.applicationPhone, 40) : "",
                applicationUrl: content.applicationMethods.includes("external") ? safeText(content.applicationUrl, 1000) : "",
                status: "published", paymentStatus: "verified", paymentReference: reference,
                publishedAt: now, activatedAt: verifiedAt, expiresAt,
                autoRenewEnabled, autoRenewStatus: autoRenewEnabled ? "enabled" : "manual",
                authorizationCode, customerEmail: autoRenewEnabled ? current.customerEmail : null,
                createdAt: now, updatedAt: now
              } },
              { upsert: true, session }
            );
          }
        }
      }

      const paymentUpdate = await payments.updateOne(
        { _id: current._id, status: { $in: ALLOWED_PENDING_STATES } },
        { $set: {
          status: "verified", providerStatus: "success", verifiedAt, expiresAt,
          providerChannel: safeText(transaction.channel, 40),
          providerTransactionId: transaction.id ?? null,
          autoRenewEnabled, autoRenewStatus: isRenewal && current.autoRenewEnabled === true && !autoRenewEnabled ? "disabled" : autoRenewEnabled ? "enabled" : "manual",
          authorizationCode, updatedAt: new Date()
        } },
        { session }
      );
      if (paymentUpdate.modifiedCount !== 1) throw new Error("JOBS_PAYMENT_STATE_CHANGED");

      if (!isRenewal) {
        const draftsUpdate = await db.collection("job_drafts").updateMany(
          { _id: { $in: drafts.map(draft => draft._id) }, ownerId: current.userId, status: "draft", paymentStatus: "unpaid" },
          { $set: { status: "submitted", paymentStatus: "verified", paymentReference: reference, submittedAt: verifiedAt, updatedAt: new Date() } },
          { session }
        );
        if (draftsUpdate.modifiedCount !== drafts.length) throw new Error("JOBS_DRAFTS_CHANGED");
      }
      await db.collection("notifications").insertOne({
        recipientId: current.userId,
        type: isRenewal ? "jobs_careers_auto_renewal_verified" : "jobs_careers_payment_verified",
        title: isRenewal ? "Jobs & Careers listing renewed" : current.type === "seeker_profile" ? "Job-seeker profile activated" : "Vacancy published",
        message: isRenewal
          ? "Your Jobs & Careers listing was automatically renewed for another 60 days."
          : current.type === "seeker_profile"
            ? (autoRenewEnabled ? "Your job-seeker profile is active for 60 days. Automatic renewal is enabled." : "Your job-seeker profile is active for 60 days. Renew manually before expiry.")
            : (drafts.length + " vacancy " + (drafts.length === 1 ? "has" : "have") + " been published for 60 days. " + (autoRenewEnabled ? "Automatic renewal is enabled." : "Renew manually before expiry.")),
        read: false, createdAt: new Date(),
        metadata: { paymentReference: reference, type: current.type, count: drafts.length, autoRenewEnabled }
      }, { session });
      result = {
        activated: true, alreadyApplied: false, type: String(current.type), expiresAt,
        autoRenewRequested: isRenewal ? true : current.autoRenewRequested === true,
        autoRenewEnabled
      };
    });
    return result;
  } finally {
    await session.endSession();
  }
}
