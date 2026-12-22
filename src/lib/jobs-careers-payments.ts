import { ObjectId, type Db } from "mongodb";
import { getMongoClient } from "@/lib/mongodb";
import { getJobExpiryDate, JOBS_CAREERS_PRICING } from "@/lib/jobs-careers-rules.mjs";

function isValidHttpsUrl(value: string) { try { const parsed = new URL(value); return parsed.protocol === "https:" && Boolean(parsed.hostname) && !parsed.username && !parsed.password; } catch { return false; } }
function isValidEmail(value: string) { const at = value.indexOf("@"); return at > 0 && at === value.lastIndexOf("@") && value.slice(at + 1).includes(".") && !value.includes(" "); }
function isValidPhone(value: string) { const allowed = new Set("0123456789+(). -"); const trimmed = value.trim(); const digits = [...trimmed].filter(char => char >= "0" && char <= "9").length; return trimmed.length >= 7 && trimmed.length <= 30 && digits >= 7 && digits <= 20 && [...trimmed].every(char => allowed.has(char)); }

type VerifiedTransaction = {
  status?: string;
  reference?: string;
  amount?: number | string;
  currency?: string;
  paid_at?: string;
  channel?: string;
};

export async function activateVerifiedJobsCareersPayment(db: Db, payment: Record<string, any>, transaction: VerifiedTransaction) {
  const reference = String(payment.reference || "");
  const expectedAmount = payment.type === "seeker_profile" ? JOBS_CAREERS_PRICING.seekerProfileGhs * 100 : payment.type === "hirer_package" ? JOBS_CAREERS_PRICING.hirerPackageGhs * 100 : -1;
  if (!reference || Number(payment.amountSubunit) !== expectedAmount || transaction.status !== "success" || transaction.reference !== reference ||
      Number(transaction.amount) !== Number(payment.amountSubunit) || String(transaction.currency || "").toUpperCase() !== "GHS" ||
      String(payment.currency || "").toUpperCase() !== "GHS" || payment.provider !== "paystack" ||
      !(payment.userId instanceof ObjectId)) {
    throw new Error("JOBS_PAYMENT_VERIFICATION_MISMATCH");
  }

  await Promise.all([
    db.collection("job_seeker_profiles").createIndex({ ownerId: 1 }, { unique: true, name: "job_seeker_profiles_owner_unique" }),
    db.collection("job_vacancies").createIndex({ sourceDraftId: 1 }, { unique: true, partialFilterExpression: { sourceDraftId: { $type: "objectId" } }, name: "job_vacancies_source_draft_unique" })
  ]);
  const client = await getMongoClient();
  const session = client.startSession();
  let result: { type: string; expiresAt: Date; alreadyApplied: boolean } | null = null;
  try {
    await session.withTransaction(async () => {
      const payments = db.collection("job_careers_payments");
      const current = await payments.findOne({ _id: payment._id, userId: payment.userId }, { session });
      if (!current) throw new Error("JOBS_PAYMENT_MISSING");
      if (current.status === "verified") {
        result = { type: String(current.type), expiresAt: current.expiresAt instanceof Date ? current.expiresAt : new Date(), alreadyApplied: true };
        return;
      }
      if (!["pending", "initializing", "initialization_unknown"].includes(String(current.status))) throw new Error("JOBS_PAYMENT_STATE_CHANGED");
      const verifiedAt = transaction.paid_at && Number.isFinite(Date.parse(transaction.paid_at)) ? new Date(transaction.paid_at) : new Date();
      let expiresAt = getJobExpiryDate(verifiedAt);
      const profileId = current.profileId instanceof ObjectId ? current.profileId : null;
      const vacancyIds = Array.isArray(current.vacancyIds) ? current.vacancyIds.filter((id: unknown) => id instanceof ObjectId) : [];
      const isProfileRenewal = current.type === "seeker_profile" && Boolean(profileId);
      const isVacancyRenewal = current.type === "hirer_package" && vacancyIds.length > 0;
      const draftIds = Array.isArray(current.draftIds) ? current.draftIds.filter((id: unknown) => id instanceof ObjectId) : [];
      const drafts = isProfileRenewal || isVacancyRenewal ? [] : await db.collection("job_drafts").find({
        _id: { $in: draftIds },
        ownerId: current.userId,
        type: current.type === "seeker_profile" ? "seeker_profile" : "vacancy",
        status: "draft",
        paymentStatus: "unpaid"
      }, { session }).toArray();
      if ((!isProfileRenewal && !isVacancyRenewal) && (drafts.length !== draftIds.length || drafts.length < 1 || drafts.length > (current.type === "hirer_package" ? 2 : 1))) throw new Error("JOBS_DRAFTS_CHANGED");
      if (isProfileRenewal && (draftIds.length !== 0 || !profileId)) throw new Error("JOBS_DRAFTS_CHANGED");
      if (isVacancyRenewal && (draftIds.length !== 0 || vacancyIds.length > 2)) throw new Error("JOBS_DRAFTS_CHANGED");

      if (current.type === "seeker_profile") {
        if (isProfileRenewal && profileId) {
          const existingProfile = await db.collection("job_seeker_profiles").findOne({ _id: profileId, ownerId: current.userId, status: { $in: ["active", "expired"] }, paymentStatus: "verified" }, { session });
          if (!existingProfile) throw new Error("JOBS_PROFILE_RENEWAL_INVALID");
          const base = existingProfile.expiresAt instanceof Date && existingProfile.expiresAt > verifiedAt ? existingProfile.expiresAt : verifiedAt;
          expiresAt = getJobExpiryDate(base);
          await db.collection("job_seeker_profiles").updateOne(
            { _id: profileId, ownerId: current.userId, status: existingProfile.status, expiresAt: existingProfile.expiresAt },
            { $set: { status: "active", paymentStatus: "verified", paymentReference: reference, renewedAt: verifiedAt, expiresAt, updatedAt: new Date() }, $unset: { expiryNoticeSentAt: "", expiredNoticeSentAt: "" } },
            { session }
          );
        } else {
          const draft = drafts[0];
          await db.collection("job_seeker_profiles").updateOne(
            { ownerId: current.userId },
            { $set: {
              ownerId: current.userId,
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
        }
      } else if (current.type === "hirer_package" && isVacancyRenewal) {
        const renewalVacancies = await db.collection("job_vacancies").find({
          _id: { $in: vacancyIds },
          ownerId: current.userId,
          paymentStatus: "verified",
          status: { $in: ["published", "expired"] }
        }, { session }).toArray();
        if (renewalVacancies.length !== vacancyIds.length) throw new Error("JOBS_VACANCIES_CHANGED");
        for (const vacancy of renewalVacancies) {
          if (vacancy.deadline instanceof Date && vacancy.deadline <= verifiedAt) throw new Error("JOBS_VACANCY_DEADLINE_PASSED");
          if (vacancy.deadline instanceof Date && vacancy.expiresAt instanceof Date && vacancy.deadline <= vacancy.expiresAt) throw new Error("JOBS_VACANCY_DEADLINE_RENEWAL_UNSUPPORTED");
          const base = vacancy.expiresAt instanceof Date && vacancy.expiresAt > verifiedAt ? vacancy.expiresAt : verifiedAt;
          const termExpiry = getJobExpiryDate(base);
          const nextExpiry = vacancy.deadline instanceof Date && vacancy.deadline < termExpiry ? vacancy.deadline : termExpiry;
          if (nextExpiry > expiresAt) expiresAt = nextExpiry;
          const updatedVacancy = await db.collection("job_vacancies").updateOne(
            { _id: vacancy._id, ownerId: current.userId, status: vacancy.status, expiresAt: vacancy.expiresAt },
            { $set: { status: "published", paymentStatus: "verified", paymentReference: reference, renewedAt: verifiedAt, publishedAt: vacancy.status === "expired" ? new Date() : vacancy.publishedAt, expiresAt: nextExpiry, updatedAt: new Date() }, $unset: { expiryNoticeSentAt: "", expiredNoticeSentAt: "" } },
            { session }
          );
          if (updatedVacancy.modifiedCount !== 1) throw new Error("JOBS_VACANCIES_CHANGED");
        }
      } else if (current.type === "hirer_package") {
        for (const draft of drafts) {
          const content = draft.content || {};
          const title = typeof content.title === "string" ? content.title.trim() : "";
          const description = typeof content.description === "string" ? content.description.trim() : "";
          if (title.length < 3 || description.length < 20) throw new Error("JOBS_VACANCY_INCOMPLETE");
          const methods = Array.isArray(content.applicationMethods) ? content.applicationMethods : [];
          const hasKejetia = methods.includes("kejetia");
          const hasExternal = methods.includes("external") && typeof content.applicationUrl === "string" && isValidHttpsUrl(content.applicationUrl);
          const hasDirect = methods.includes("direct") && content.showApplicationContact === true && (Boolean(String(content.applicationEmail || "").trim()) || Boolean(String(content.applicationPhone || "").trim()));
          if (!hasKejetia && !hasExternal && !hasDirect) throw new Error("JOBS_APPLICATION_METHOD_MISSING");
          if (content.showApplicationContact === true && methods.includes("direct")) {
            const email = String(content.applicationEmail || "").trim(); const phone = String(content.applicationPhone || "").trim();
            if ((email && !isValidEmail(email)) || (phone && !isValidPhone(phone)) || (!email && !phone)) throw new Error("JOBS_PUBLIC_CONTACT_INVALID");
          }
          const deadline = typeof content.deadline === "string" && /^\d{4}-\d{2}-\d{2}$/.test(content.deadline) ? new Date(content.deadline + "T23:59:59.999Z") : null;
          if (deadline && (!Number.isFinite(deadline.getTime()) || deadline.toISOString().slice(0, 10) !== content.deadline || deadline <= verifiedAt)) throw new Error("JOBS_VACANCY_DEADLINE_PASSED");
          const salaryDisclosure = ["not_disclosed", "range", "exact"].includes(String(content.salaryDisclosure)) ? String(content.salaryDisclosure) : "not_disclosed";
          const salaryMin = typeof content.salaryMin === "number" && Number.isFinite(content.salaryMin) && content.salaryMin >= 0 ? content.salaryMin : null;
          const salaryMax = typeof content.salaryMax === "number" && Number.isFinite(content.salaryMax) && content.salaryMax >= 0 ? content.salaryMax : null;
          if (salaryDisclosure === "range" && (salaryMin === null || salaryMax === null || salaryMin > salaryMax)) throw new Error("JOBS_SALARY_RANGE_INVALID");
          if (salaryDisclosure === "exact" && salaryMin === null) throw new Error("JOBS_SALARY_EXACT_INVALID");
          const now = new Date();
          await db.collection("job_vacancies").updateOne(
            { sourceDraftId: draft._id },
            { $setOnInsert: {
              ownerId: current.userId,
              sourceDraftId: draft._id,
              title,
              employerName: typeof content.employerName === "string" ? content.employerName.trim().slice(0, 160) : "",
              employerDescription: typeof content.employerDescription === "string" ? content.employerDescription.trim().slice(0, 2000) : "",
              location: typeof content.location === "string" ? content.location.trim().slice(0, 100) : "",
              workplaceArrangement: ["on-site", "hybrid", "remote"].includes(String(content.workplaceArrangement)) ? content.workplaceArrangement : "on-site",
              employmentType: ["full-time", "part-time", "contract", "temporary", "internship", "volunteer"].includes(String(content.employmentType)) ? content.employmentType : "full-time",
              description,
              duties: typeof content.duties === "string" ? content.duties.trim().slice(0, 12000) : "",
              skills: Array.isArray(content.skills) ? content.skills.filter((value: unknown) => typeof value === "string").slice(0, 50) : typeof content.skills === "string" ? content.skills.split(",").map((value: string) => value.trim()).filter(Boolean).slice(0, 50) : [],
              qualifications: typeof content.qualifications === "string" ? content.qualifications.trim().slice(0, 5000) : "",
              experience: typeof content.experience === "string" ? content.experience.trim().slice(0, 5000) : "",
              salaryDisclosure,
              ...(salaryDisclosure !== "not_disclosed" && salaryMin !== null ? { salaryMin } : {}),
              ...(salaryDisclosure === "range" && salaryMax !== null ? { salaryMax } : {}),
              benefits: typeof content.benefits === "string" ? content.benefits.trim().slice(0, 3000) : "",
              hours: typeof content.hours === "string" ? content.hours.trim().slice(0, 300) : "",
              contractType: typeof content.contractType === "string" ? content.contractType.trim().slice(0, 300) : "",
              ...(deadline ? { deadline } : {}),
              applicationMethods: methods.filter((value: unknown) => ["kejetia", "direct", "external"].includes(String(value))),
              contactExposure: content.showApplicationContact === true,
              applicationEmail: content.showApplicationContact === true && methods.includes("direct") && typeof content.applicationEmail === "string" ? content.applicationEmail.trim().slice(0, 254) : "",
              applicationPhone: content.showApplicationContact === true && methods.includes("direct") && typeof content.applicationPhone === "string" ? content.applicationPhone.trim().slice(0, 40) : "",
              applicationUrl: methods.includes("external") && typeof content.applicationUrl === "string" && isValidHttpsUrl(content.applicationUrl) ? content.applicationUrl.slice(0, 1000) : "",
              status: "published",
              paymentStatus: "verified",
              paymentReference: reference,
              publishedAt: now,
              activatedAt: verifiedAt,
              expiresAt: deadline && deadline < getJobExpiryDate(verifiedAt) ? deadline : getJobExpiryDate(verifiedAt),
              createdAt: now,
              updatedAt: now
            } },
            { upsert: true, session }
          );
        }
      } else throw new Error("JOBS_PAYMENT_TYPE_INVALID");

      const updated = await payments.updateOne(
        { _id: current._id, status: { $in: ["pending", "initializing", "initialization_unknown"] } },
        { $set: { status: "verified", providerStatus: "success", verifiedAt, expiresAt, providerChannel: String(transaction.channel || "").slice(0, 40), updatedAt: new Date() } },
        { session }
      );
      if (updated.modifiedCount !== 1) throw new Error("JOBS_PAYMENT_STATE_CHANGED");
      if (drafts.length) {
        await db.collection("job_drafts").updateMany(
          { _id: { $in: drafts.map(draft => draft._id) }, ownerId: current.userId, status: "draft" },
          { $set: { status: "submitted", paymentStatus: "verified", paymentReference: reference, submittedAt: verifiedAt, updatedAt: new Date() } },
          { session }
        );
      }
      const activatedCount = isProfileRenewal ? 1 : isVacancyRenewal ? vacancyIds.length : drafts.length;
      await db.collection("notifications").insertOne({
        recipientId: current.userId,
        type: "jobs_careers_payment_verified",
        title: current.type === "seeker_profile" ? "Job-seeker profile activated" : "Vacancy published",
        message: current.type === "seeker_profile" ? (isProfileRenewal ? "Your job-seeker profile has been renewed for another 60-day period." : "Your job-seeker profile is active for 60 days.") : `${activatedCount} vacancy ${activatedCount === 1 ? "has" : "have"} been published or renewed. Check each vacancy for its expiry and application deadline.`,
        read: false,
        createdAt: new Date(),
        metadata: { paymentReference: reference, type: current.type, count: activatedCount, renewal: isProfileRenewal || isVacancyRenewal }
      }, { session });
      result = { type: String(current.type), expiresAt, alreadyApplied: false };
    });
  } finally {
    await session.endSession();
  }
  if (!result) throw new Error("JOBS_PAYMENT_ACTIVATION_INCOMPLETE");
  return result;
}
