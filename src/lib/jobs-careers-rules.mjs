export const JOBS_CAREERS_PRICING = Object.freeze({
  feesEnabled: false,
  seekerProfileGhs: 30,
  hirerPackageGhs: 50,
  validityDays: 60,
  expiryNoticeDays: 7,
  vacanciesPerPackage: 2
});

const DAY_MS = 24 * 60 * 60 * 1000;

export function getJobExpiryDate(verifiedPaymentAt) {
  const start = verifiedPaymentAt instanceof Date ? verifiedPaymentAt : new Date(verifiedPaymentAt);
  if (!Number.isFinite(start.getTime())) throw new TypeError("A valid verified payment date is required.");
  return new Date(start.getTime() + JOBS_CAREERS_PRICING.validityDays * DAY_MS);
}

export function shouldSendExpiryNotice(expiresAt, now = new Date()) {
  const expiry = expiresAt instanceof Date ? expiresAt : new Date(expiresAt);
  const current = now instanceof Date ? now : new Date(now);
  if (!Number.isFinite(expiry.getTime()) || !Number.isFinite(current.getTime())) return false;
  const remaining = expiry.getTime() - current.getTime();
  return remaining > 0 && remaining <= JOBS_CAREERS_PRICING.expiryNoticeDays * DAY_MS;
}

export function normalizeJobDraft(input, kind) {
  if (!input || typeof input !== "object" || Array.isArray(input)) return { ok: false, error: "Draft content must be an object." };
  if (kind !== "seeker_profile" && kind !== "vacancy") return { ok: false, error: "Choose a valid draft type." };
  const allowed = kind === "seeker_profile"
    ? ["title", "summary", "skills", "qualifications", "experience", "education", "location", "employmentTypes", "availability", "salaryExpectation", "cvFileId", "portfolioUrl", "discoverable", "contactPreferences"]
    : ["title", "employerName", "employerDescription", "location", "workplaceArrangement", "employmentType", "description", "duties", "skills", "qualifications", "experience", "salaryMin", "salaryMax", "salaryDisclosure", "benefits", "hours", "contractType", "deadline", "applicationMethods", "applicationEmail", "applicationPhone", "applicationUrl", "contactPreferences"];
  const result = {};
  for (const key of allowed) {
    if (Object.hasOwn(input, key)) result[key] = input[key];
  }
  for (const key of ["title", "summary", "employerName", "employerDescription", "location", "description", "duties", "qualifications", "experience", "availability", "salaryDisclosure", "hours", "contractType", "applicationEmail", "applicationPhone", "applicationUrl", "portfolioUrl"]) {
    if (typeof result[key] === "string") result[key] = result[key].trim().slice(0, key === "description" || key === "duties" || key === "summary" ? 12000 : 500);
  }
  if (typeof result.skills === "string") result.skills = result.skills.split(",").map(v => v.trim()).filter(Boolean).slice(0, 50);
  if (Array.isArray(result.skills)) result.skills = result.skills.filter(v => typeof v === "string").map(v => v.trim().slice(0, 80)).filter(Boolean).slice(0, 50);
  if (typeof result.cvFileId === "string") {
    result.cvFileId = result.cvFileId.trim();
    if (result.cvFileId && !/^[a-f0-9]{24}$/i.test(result.cvFileId)) return { ok: false, error: "Upload your CV using the private CV upload control." };
  }
  if (typeof result.qualifications === "string") result.qualifications = result.qualifications.trim().slice(0, 5000);
  if (typeof result.experience === "string") result.experience = result.experience.trim().slice(0, 5000);
  if (kind === "seeker_profile" && result.discoverable !== true) result.discoverable = false;
  if (kind === "vacancy") {
    for (const key of ["salaryMin", "salaryMax"]) {
      if (result[key] === "" || result[key] === null || result[key] === undefined) {
        delete result[key];
      } else {
        const amount = Number(result[key]);
        if (!Number.isFinite(amount) || amount < 0 || amount > 1000000) {
          return { ok: false, error: "Salary must be between GH₵0 and GH₵1,000,000 per month." };
        }
        result[key] = Math.round(amount * 100) / 100;
      }
    }
    if (result.salaryMin !== undefined && result.salaryMax !== undefined && result.salaryMin > result.salaryMax) {
      return { ok: false, error: "Minimum salary cannot exceed maximum salary." };
    }
    if (Array.isArray(result.applicationMethods)) result.applicationMethods = [...new Set(result.applicationMethods.filter(v => ["kejetia", "direct", "external"].includes(v)))];
    if (typeof result.applicationMethods === "string") result.applicationMethods = [result.applicationMethods].filter(v => ["kejetia", "direct", "external"].includes(v));
  }
  return { ok: true, value: result };
}

export function canPublishVacancy(vacancy, payment) {
  return Boolean(
    vacancy && vacancy.status === "draft" &&
    payment && payment.status === "verified" &&
    payment.amountSubunit === JOBS_CAREERS_PRICING.hirerPackageGhs * 100 &&
    payment.currency === "GHS" &&
    payment.userId && vacancy.ownerId &&
    String(payment.userId) === String(vacancy.ownerId)
  );
}
